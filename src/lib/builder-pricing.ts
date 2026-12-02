// ============ ЕДИНАЯ ФОРМУЛА ЦЕНЫ КОНСТРУКТОРА ============
// Адаптация src/lib/cake-builder-pricing.ts (upload/cake-builder.md §7):
// клиент считает оценку для RFQ, сервер — валидирует конфиг и пересчитывает
// ту же формулой по одному и тому же каталогу (builder-options.ts).
// Клиентская цена НЕ доверяется: в API она не отправляется.
// Ярусы и форма в формулу НЕ входят — это подсказки для кондитера (§7).

import {
  BUILDER_EXTRA_SERVINGS_RATE,
  getBuilderBase,
  getBuilderCoating,
  getBuilderDecoration,
  getBuilderDietary,
  getBuilderFilling,
  getBuilderProductType,
  type BuilderFilling,
} from '@/lib/builder-options'

export interface BuilderPricingConfig {
  productType: string
  base?: string | null
  filling?: string | null
  coating?: string | null
  /** Каталог начинок из БД (fillings-catalog): допустимые id и доплаты сверх статики */
  fillingsCatalog?: readonly BuilderFilling[]
  /** Идентификаторы декора из каталога (с доплатой) */
  decorationIds?: readonly string[]
  /** Свободные декоративные элементы без доплаты (ТЗ покупателя) */
  customDecorations?: readonly string[]
  servings?: number | null
  quantity?: number | null
  /** Ограничения питания — без цены, подсказка кондитеру */
  dietaryIds?: readonly string[]
}

/** Начинка: статический каталог + расширение из БД (приоритет у статики). */
function resolveFilling(config: BuilderPricingConfig, id: string | null | undefined): BuilderFilling | undefined {
  const staticFilling = getBuilderFilling(id)
  if (staticFilling) return staticFilling
  if (!id || !config.fillingsCatalog) return undefined
  return config.fillingsCatalog.find((f) => f.id === id)
}

/** Цена без региональных надбавок: базовые компоненты + порции/количество. */
export function calculateBuilderUnitPrice(config: BuilderPricingConfig): number | null {
  const pt = getBuilderProductType(config.productType)
  if (!pt) return null

  const base = getBuilderBase(config.base)
  const filling = resolveFilling(config, config.filling)
  const coating = getBuilderCoating(config.coating)
  const decorTotal = (config.decorationIds ?? []).reduce<number>((sum, id) => {
    const d = getBuilderDecoration(id)
    return sum + (d ? d.price : 0)
  }, 0)

  const unit = pt.priceBase + (base?.price ?? 0) + (filling?.price ?? 0) + (coating?.price ?? 0) + decorTotal

  if (pt.unit === 'SERVINGS') {
    const servings = Math.max(pt.minServings, Math.min(pt.maxServings, config.servings ?? pt.defaultServings))
    const extra = Math.max(0, servings - pt.minServings)
    return unit + extra * BUILDER_EXTRA_SERVINGS_RATE
  }
  const quantity = Math.max(pt.minQuantity, Math.min(pt.maxQuantity, config.quantity ?? pt.defaultQuantity))
  return unit * quantity
}

/** Итоговая оценка для RFQ. null — если тип изделия неизвестен. */
export function calculateBuilderPrice(config: BuilderPricingConfig): number | null {
  const price = calculateBuilderUnitPrice(config)
  if (price == null) return null
  // защита от отрицательной базы (аналог region-clamp из §7)
  return Math.max(0, price)
}

// ---------- Валидация (fail-closed: неизвестные id → отказ) ----------

export interface BuilderValidationOk {
  ok: true
}
export interface BuilderValidationError {
  ok: false
  error: string
}
export type BuilderValidationResult = BuilderValidationOk | BuilderValidationError

const fail = (error: string): BuilderValidationResult => ({ ok: false, error })

export function validateBuilderConfig(config: BuilderPricingConfig): BuilderValidationResult {
  const pt = getBuilderProductType(config.productType)
  if (!pt) return fail('Неизвестный тип изделия')

  if (config.base != null && !getBuilderBase(config.base)) return fail('Неизвестная основа')
  if (config.filling != null && !resolveFilling(config, config.filling)) return fail('Неизвестная начинка')
  if (config.coating != null && !getBuilderCoating(config.coating)) return fail('Неизвестное покрытие')

  if ((config.decorationIds ?? []).length > 10) return fail('Не более 10 элементов декора')
  for (const id of config.decorationIds ?? []) {
    if (!getBuilderDecoration(id)) return fail('Неизвестный элемент декора')
  }

  if ((config.customDecorations ?? []).length > 10) return fail('Не более 10 свободных пожеланий по декору')
  for (const d of config.customDecorations ?? []) {
    if (typeof d !== 'string' || !d.trim() || d.length > 120) return fail('Некорректное пожелание по декору')
  }

  if ((config.dietaryIds ?? []).length > 6) return fail('Не более 6 ограничений питания')
  for (const id of config.dietaryIds ?? []) {
    if (!getBuilderDietary(id)) return fail('Неизвестное ограничение питания')
  }

  if (config.servings != null && (!Number.isInteger(config.servings) || config.servings < 1 || config.servings > 999))
    return fail('Некорректное количество порций')
  if (config.quantity != null && (!Number.isInteger(config.quantity) || config.quantity < 1 || config.quantity > 999))
    return fail('Некорректное количество изделий')

  // проверка цены до и после clamp (см. §7)
  const priceBefore = calculateBuilderUnitPrice(config)
  if (priceBefore == null || priceBefore < 0) return fail('Не удалось рассчитать оценку изделия')
  if (calculateBuilderPrice(config) == null) return fail('Не удалось рассчитать оценку изделия')

  return { ok: true }
}

// ---------- Человекочитаемое описание ----------

/** «Торт: ванильный бисквит, начинка: малиновый конфитюр, покрытие: крем-чиз,
 *  декор: свежие ягоды, макарунсы; 12 порций» — заголовок и сводка заявки. */
export function describeBuilderConfig(config: BuilderPricingConfig): string {
  const pt = getBuilderProductType(config.productType)
  if (!pt) return config.productType

  const parts: string[] = [pt.label]
  const base = getBuilderBase(config.base)
  if (base) parts.push(base.label)
  const filling = resolveFilling(config, config.filling)
  if (filling) parts.push(`начинка: ${filling.label}`)
  const coating = getBuilderCoating(config.coating)
  if (coating) parts.push(`покрытие: ${coating.label}`)

  const decorLabels = [
    ...(config.decorationIds ?? []).map((id) => getBuilderDecoration(id)?.label).filter((x): x is string => !!x),
    ...(config.customDecorations ?? []).filter((d) => d.trim()),
  ]
  if (decorLabels.length > 0) parts.push(`декор: ${decorLabels.join(', ')}`)

  let summary = parts.join(', ')
  if (pt.unit === 'SERVINGS') {
    const servings = config.servings ?? pt.defaultServings
    summary += ` · ${servings} ${pluralRu(servings, 'порция', 'порции', 'порций')}`
  } else {
    const quantity = config.quantity ?? pt.defaultQuantity
    summary += ` · ${quantity} ${pluralRu(quantity, 'штука', 'штуки', 'штук')}`
  }
  return summary
}

function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}
