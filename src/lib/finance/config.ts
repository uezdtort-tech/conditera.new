// Конфигурация финансовой модели Conditera.
// ЕДИНСТВЕННЫЙ источник тарифных констант для расчётных модулей (src/lib/finance/*).
// Значения по умолчанию — проектные; финальные ставки утверждает владелец
// (см. docs/domain/financial-model.md, раздел «Открытые вопросы владельцу»).
// Все суммы — целые числа в копейках (RUB).

// ---------- Тарифы кондитера ----------
export type Tariff = 'BASIC' | 'ADVANCED' | 'TOP'

/** Базовая ставка комиссии по тарифу (доля от суммы после скидки) */
export const TARIFF_RATES: Record<Tariff, number> = {
  BASIC: 0.12,
  ADVANCED: 0.1,
  TOP: 0.08,
}

/** Абонентская плата за тариф, копейки/мес (0 = без абонплаты) */
export const TARIFF_MONTHLY_FEE_KOPECKS: Record<Tariff, number> = {
  BASIC: 0,
  ADVANCED: 99_000, // 990 ₽/мес
  TOP: 299_000, // 2 990 ₽/мес
}

// ---------- Категории каталога ----------
export type CategoryKey =
  | 'CAKE'
  | 'BENTO'
  | 'DESSERTS'
  | 'SETS'
  | 'SWEET_TABLE'
  | 'OTHER'

/** Множитель категории на базовую ставку комиссии */
export const CATEGORY_MULTIPLIER: Record<CategoryKey, number> = {
  CAKE: 1.0,
  BENTO: 0.95,
  DESSERTS: 0.9,
  SETS: 0.95,
  SWEET_TABLE: 0.85,
  OTHER: 1.0,
}

// ---------- Сегменты ----------
export type Segment = 'B2C' | 'B2B'

/** Скидка B2B-сегмента к ставке комиссии, п.п. */
export const B2B_COMMISSION_DISCOUNT_PP = 0.02

// ---------- Минимальные комиссии и сборы ----------
/** Минимальная комиссия B2C, копейки (согласовано с money.ts MIN_COMMISSION_KOPECKS) */
export const MIN_COMMISSION_KOPECKS = 5_000
/** Минимальная комиссия B2B, копейки */
export const MIN_COMMISSION_B2B_KOPECKS = 30_000

/** Сервисный сбор покупателя B2C: 3%, не меньше 30 ₽ (согласовано с money.ts) */
export const SERVICE_FEE_RATE = 0.03
export const MIN_SERVICE_FEE_KOPECKS = 3_000
/** Сервисный сбор покупателя B2B: 1%, не меньше 200 ₽ */
export const SERVICE_FEE_B2B_RATE = 0.01
export const MIN_SERVICE_FEE_B2B_KOPECKS = 20_000

// ---------- Промо ----------
/** Доля промо-скидки, которую платформа компенсирует кондитеру из комиссии */
export const PLATFORM_PROMO_SHARE = 0.5

// ---------- Эскроу и подтверждение ----------
/** Автоподтверждение заказа: часов после HANDED_OVER */
export const AUTO_CONFIRM_HOURS = 48
/** Холд-период после завершения заказа до доступности выплаты, часов */
export const PAYOUT_HOLD_HOURS = 24
/** Минимальная сумма выплаты, копейки */
export const MIN_PAYOUT_KOPECKS = 100_000 // 1 000 ₽
/** Окно претензии по качеству после передачи, часов */
export const QUALITY_CLAIM_WINDOW_HOURS = 24

// ---------- Рецепты ----------
/** Комиссия платформы на маркетплейсе рецептов (плоская ставка) */
export const RECIPE_COMMISSION_RATE = 0.2
export const RECIPE_MIN_COMMISSION_KOPECKS = 2_000
/** Холд выплаты автору рецепта после покупки, часов */
export const RECIPE_PAYOUT_HOLD_HOURS = 72

// ---------- Реклама и продвижение ----------
export type PlacementType =
  | 'CATALOG_TOP' // закреп в каталоге города
  | 'CATEGORY_BANNER' // баннер в подкатегории
  | 'HOMEPAGE_BANNER' // баннер на главной
  | 'CPM_SLOT' // показы в каталоге по модели CPM

export const ADS_PLACEMENTS: Record<
  Exclude<PlacementType, 'CPM_SLOT'>,
  { priceKopecks: number; unit: 'DAY' | 'WEEK' }
> = {
  CATALOG_TOP: { priceKopecks: 150_000, unit: 'DAY' }, // 1 500 ₽/день
  CATEGORY_BANNER: { priceKopecks: 250_000, unit: 'WEEK' }, // 2 500 ₽/нед
  HOMEPAGE_BANNER: { priceKopecks: 800_000, unit: 'WEEK' }, // 8 000 ₽/нед
}

/** Стоимость 1000 показов для CPM_SLOT, копейки */
export const ADS_CPM_KOPECKS = 5_000 // 50 ₽ / 1000 показов

// ---------- Округление ----------
/** Все ставки применяются к копейкам с округлением до целой копейки (Math.round) */
export const ROUND_MODE = 'HALF_UP' as const

// ---------- Маппинг slug категории каталога → ключ множителя ----------
// Каталог хранит произвольные slug; расчёт комиссии оперирует канон-ключами.
// Расширение списка — дополнение маппинга без правок расчётных модулей.

const SLUG_CATEGORY_MAP: Record<string, CategoryKey> = {
  cakes: 'CAKE',
  'wedding': 'CAKE',
  'kids-cakes': 'CAKE',
  diet: 'CAKE',
  bento: 'BENTO',
  cupcakes: 'DESSERTS',
  pastries: 'DESSERTS',
  eclairs: 'DESSERTS',
  tarts: 'DESSERTS',
  cheesecakes: 'DESSERTS',
  pies: 'DESSERTS',
  rolls: 'DESSERTS',
  meringue: 'DESSERTS',
  'cup-desserts': 'DESSERTS',
  cookies: 'DESSERTS',
  gingerbread: 'DESSERTS',
  macarons: 'DESSERTS',
  candy: 'DESSERTS',
  chocolate: 'DESSERTS',
  zephyr: 'DESSERTS',
  bakery: 'DESSERTS',
  sets: 'SETS',
  'gift-boxes': 'SETS',
  'holiday-sets': 'SETS',
  'candy-bar': 'SWEET_TABLE',
}

/** Ключ категории для расчёта комиссии по slug (неизвестный slug → OTHER). */
export function categoryKeyFromSlug(slug: string | null | undefined): CategoryKey {
  if (!slug) return 'OTHER'
  return SLUG_CATEGORY_MAP[slug] ?? 'OTHER'
}
