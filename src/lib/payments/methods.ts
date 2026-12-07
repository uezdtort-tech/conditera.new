// ============================================================================
// Чистая логика платёжных методов Conditera.
// Маршрут А — PLATFORM: оплата через платформу (YooKassa), деньги в эскроу.
// Маршрут Б — DIRECT_BANK / DIRECT_CASH: деньги напрямую кондитеру, мимо
// платёжного контура платформы (никогда не эскроу, не выплаты, не баланс).
//
// Функции чистые и без зависимостей — покрываются unit-тестами
// (methods.test.ts) и безопасно переиспользуются API-роутами.
// ============================================================================

export type PaymentMethod = 'PLATFORM' | 'DIRECT_BANK' | 'DIRECT_CASH'

export const ALL_PAYMENT_METHODS: PaymentMethod[] = ['PLATFORM', 'DIRECT_BANK', 'DIRECT_CASH']

export const DIRECT_METHODS: readonly PaymentMethod[] = ['DIRECT_BANK', 'DIRECT_CASH']

export function isDirectMethod(method: PaymentMethod): boolean {
  return (DIRECT_METHODS as readonly string[]).includes(method)
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  PLATFORM: 'Картой онлайн через Conditera',
  DIRECT_BANK: 'Банковский перевод кондитеру',
  DIRECT_CASH: 'Наличными при передаче',
}

// ---------- настройки платформы (PlatformSettings, singleton) ----------

export interface PlatformPaymentSettings {
  platformPaymentsEnabled: boolean
  directBankEnabled: boolean
  directCashEnabled: boolean
}

export const DEFAULT_PLATFORM_PAYMENT_SETTINGS: PlatformPaymentSettings = {
  platformPaymentsEnabled: true,
  directBankEnabled: true,
  directCashEnabled: false,
}

// ---------- настройки кондитера (ConfectionerProfile) ----------

export interface ConfectionerPaymentSettings {
  acceptPlatform: boolean
  acceptDirectBank: boolean
  acceptDirectCash: boolean
  /** Реквизиты заполнены — без них банковский перевод невозможен */
  hasBankDetails: boolean
}

// ---------- результат разрешения ----------

export type MethodAvailability = Record<PaymentMethod, boolean>

export interface MethodResolution {
  available: MethodAvailability
  /** Способ, который чекаут предлагает по умолчанию */
  defaultMethod: PaymentMethod | null
  /** Причины недоступности — для подсказок в интерфейсе */
  reasons: Partial<Record<PaymentMethod, string>>
}

/**
 * Пересечение глобальных настроек администратора и настроек кондитера.
 * Если администратор отключил способ, кондитер не может его «включить сам»:
 * его флаг учитывается только когда способ разрешён глобально.
 */
export function resolveAvailableMethods(
  settings: PlatformPaymentSettings,
  confectioner: ConfectionerPaymentSettings
): MethodResolution {
  const available: MethodAvailability = {
    PLATFORM: settings.platformPaymentsEnabled && confectioner.acceptPlatform,
    DIRECT_BANK:
      settings.directBankEnabled && confectioner.acceptDirectBank && confectioner.hasBankDetails,
    DIRECT_CASH: settings.directCashEnabled && confectioner.acceptDirectCash,
  }

  const reasons: Partial<Record<PaymentMethod, string>> = {}
  if (!settings.platformPaymentsEnabled && !confectioner.acceptPlatform) {
    reasons.PLATFORM = 'Оплата через платформу отключена администратором и кондитером'
  } else if (!settings.platformPaymentsEnabled) {
    reasons.PLATFORM = 'Оплата через платформу отключена администратором'
  } else if (!confectioner.acceptPlatform) {
    reasons.PLATFORM = 'Кондитер не принимает оплату через платформу'
  }
  if (!settings.directBankEnabled && !confectioner.acceptDirectBank) {
    reasons.DIRECT_BANK = 'Банковский перевод отключён администратором и кондитером'
  } else if (!settings.directBankEnabled) {
    reasons.DIRECT_BANK = 'Банковский перевод отключён администратором'
  } else if (!confectioner.acceptDirectBank) {
    reasons.DIRECT_BANK = 'Кондитер не принимает банковский перевод'
  } else if (!confectioner.hasBankDetails) {
    reasons.DIRECT_BANK = 'Кондитер ещё не заполнил реквизиты для перевода'
  }
  if (!settings.directCashEnabled && !confectioner.acceptDirectCash) {
    reasons.DIRECT_CASH = 'Наличная оплата отключена администратором и кондитером'
  } else if (!settings.directCashEnabled) {
    reasons.DIRECT_CASH = 'Наличная оплата отключена администратором'
  } else if (!confectioner.acceptDirectCash) {
    reasons.DIRECT_CASH = 'Кондитер не принимает наличные'
  }

  const defaultMethod =
    (Object.keys(available) as PaymentMethod[]).find((m) => available[m]) ?? null

  return { available, defaultMethod, reasons }
}

export interface MethodCheck {
  ok: boolean
  reason: string | null
}

/** Серверная проверка выбранного способа при создании заказа */
export function validateMethodForOrder(
  method: PaymentMethod,
  resolution: MethodResolution
): MethodCheck {
  if (!(ALL_PAYMENT_METHODS as string[]).includes(method)) {
    return { ok: false, reason: 'Неизвестный способ оплаты' }
  }
  if (resolution.available[method]) return { ok: true, reason: null }
  return { ok: false, reason: resolution.reasons[method] ?? 'Способ оплаты недоступен' }
}

// ---------- суммы ----------

/** Копейки → строка «1234.56» для YooKassa amount.value */
export function kopecksToAmountValue(amountKopecks: number): string {
  const rounded = Math.round(amountKopecks)
  if (rounded <= 0) throw new Error('Сумма платежа должна быть положительной')
  return (rounded / 100).toFixed(2)
}

/** Строка «1234.56» от провайдера → копейки (защита от float-хвостов) */
export function amountValueToKopecks(value: string): number {
  const normalized = String(value).replace(',', '.').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error(`Некорректная сумма провайдера: ${value}`)
  }
  const [rub, kop = ''] = normalized.split('.')
  return Number(rub) * 100 + Number((kop + '0').slice(0, 2))
}
