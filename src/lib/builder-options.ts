// ============ КАТАЛОГ ОПЦИЙ КОНСТРУКТОРА ============
// Адаптация CAKE_BUILDER_OPTIONS (см. upload/cake-builder.md §5.1) под
// справочник изделий Conditera. Статический фундамент: сервер и клиент
// читают одни и те же данные, идентификаторы валидируются на сервере.
// Все цены в копейках (доплата к базовой цене типа изделия).

export type BuilderUnit = 'SERVINGS' | 'PIECES'

export interface BuilderProductType {
  id: string
  label: string
  emoji: string
  /** Ед. расчёта: SERVINGS — цена за торт + доплата за порции, PIECES — цена за штуку × количество */
  unit: BuilderUnit
  /** Базовая цена (копейки): SERVINGS — за изделие, PIECES — за штуку */
  priceBase: number
  defaultServings: number
  minServings: number
  maxServings: number
  defaultQuantity: number
  minQuantity: number
  maxQuantity: number
  /** Нужна ли основа (бисквит и т.п.): [] — основа не требуется */
  applicableBases: string[]
  /** Обязательна ли начинка для расчёта шага */
  requiresFilling: boolean
  hasTiers: boolean
  hasShape: boolean
}

export interface BuilderOption {
  id: string
  label: string
  emoji?: string
  price: number
  description?: string
}

export interface BuilderFilling extends BuilderOption {
  flavorGroup: string
  colorCode: string
}

/** Начинка из БД-каталога (плюс варианты выбора и рекомендуемые основы). */
export interface CatalogFilling extends BuilderFilling {
  /** Варианты на выбор: «Малина / Вишня / Клубника» */
  variants: string[]
  /** Рекомендуемые основы (id из BUILDER_BASES) */
  bases: string[]
  /** Краткий состав из производственной карты («Начинки.xlsx») */
  composition?: string
  /** Краткая технология приготовления */
  technology?: string
}

export interface BuilderShape {
  id: string
  label: string
  emoji: string
}

export interface BuilderTier {
  tiers: number
  label: string
  hint: string
}

export interface BuilderDietary {
  id: string
  label: string
}

// ---------- Типы изделий (совпадают с enum /api/requests) ----------

export const BUILDER_PRODUCT_TYPES: BuilderProductType[] = [
  {
    id: 'ТОРТ',
    label: 'Торт',
    emoji: '🎂',
    unit: 'SERVINGS',
    priceBase: 150_000,
    defaultServings: 12,
    minServings: 6,
    maxServings: 100,
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 10,
    applicableBases: ['biscuit-vanilla', 'biscuit-chocolate', 'velvet-red', 'honey', 'cheesecake', 'chiffon'],
    requiresFilling: true,
    hasTiers: true,
    hasShape: true,
  },
  {
    id: 'БЕНТО',
    label: 'Бенто-тортик',
    emoji: '🍰',
    unit: 'PIECES',
    priceBase: 90_000,
    defaultServings: 2,
    minServings: 1,
    maxServings: 4,
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 10,
    applicableBases: ['biscuit-vanilla', 'biscuit-chocolate', 'velvet-red', 'cheesecake'],
    requiresFilling: true,
    hasTiers: false,
    hasShape: true,
  },
  {
    id: 'КАПКЕЙКИ',
    label: 'Капкейки',
    emoji: '🧁',
    unit: 'PIECES',
    priceBase: 18_000,
    defaultServings: 1,
    minServings: 1,
    maxServings: 4,
    defaultQuantity: 12,
    minQuantity: 6,
    maxQuantity: 100,
    applicableBases: ['biscuit-vanilla', 'biscuit-chocolate', 'velvet-red'],
    requiresFilling: true,
    hasTiers: false,
    hasShape: false,
  },
  {
    id: 'ПИРОЖНЫЕ',
    label: 'Пирожные',
    emoji: '🍮',
    unit: 'PIECES',
    priceBase: 12_000,
    defaultServings: 1,
    minServings: 1,
    maxServings: 4,
    defaultQuantity: 12,
    minQuantity: 4,
    maxQuantity: 50,
    applicableBases: ['biscuit-vanilla', 'biscuit-chocolate', 'cheesecake', 'chiffon'],
    requiresFilling: true,
    hasTiers: false,
    hasShape: false,
  },
  {
    id: 'НАБОР',
    label: 'Набор',
    emoji: '🎁',
    unit: 'PIECES',
    priceBase: 250_000,
    defaultServings: 1,
    minServings: 1,
    maxServings: 4,
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 10,
    applicableBases: [],
    requiresFilling: false,
    hasTiers: false,
    hasShape: false,
  },
  {
    id: 'СЛАДКИЙ_СТОЛ',
    label: 'Сладкий стол',
    emoji: '🎪',
    unit: 'SERVINGS',
    priceBase: 300_000,
    defaultServings: 30,
    minServings: 20,
    maxServings: 200,
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 5,
    applicableBases: [],
    requiresFilling: false,
    hasTiers: false,
    hasShape: false,
  },
  {
    id: 'ВЫПЕЧКА',
    label: 'Выпечка',
    emoji: '🥧',
    unit: 'PIECES',
    priceBase: 90_000,
    defaultServings: 1,
    minServings: 1,
    maxServings: 12,
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 20,
    applicableBases: ['puff', 'cheesecake'],
    requiresFilling: false,
    hasTiers: false,
    hasShape: false,
  },
  {
    id: 'ШОКОЛАД',
    label: 'Шоколад',
    emoji: '🍫',
    unit: 'PIECES',
    priceBase: 50_000,
    defaultServings: 1,
    minServings: 1,
    maxServings: 4,
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 20,
    applicableBases: [],
    requiresFilling: false,
    hasTiers: false,
    hasShape: false,
  },
]

// ---------- Основы ----------

export const BUILDER_BASES: BuilderOption[] = [
  { id: 'biscuit-vanilla', label: 'Ванильный бисквит', emoji: '🌾', price: 0, description: 'Классический воздушный бисквит' },
  { id: 'biscuit-chocolate', label: 'Шоколадный бисквит', emoji: '🍫', price: 0, description: 'Насыщенный какао-бисквит' },
  { id: 'velvet-red', label: 'Красный бархат', emoji: '❤️', price: 10_000, description: 'Классика с кислинкой крем-чиза' },
  { id: 'honey', label: 'Медовик', emoji: '🍯', price: 5_000, description: 'Тонкие медовые коржи со сметанным кремом' },
  { id: 'cheesecake', label: 'Чизкейк-основа', emoji: '🧀', price: 15_000, description: 'Песочная основа с сырным слоем' },
  { id: 'chiffon', label: 'Шифоновый бисквит', emoji: '☁️', price: 10_000, description: 'Особенно нежный и влажный' },
  { id: 'puff', label: 'Слоёное тесто', emoji: '🥐', price: 5_000, description: 'Для пирогов и выпечки' },
]

// ---------- Начинки (группы вкуса + цветовой свотч, по мотивам §5.2) ----------

export const BUILDER_FLAVOR_GROUPS = [
  { id: 'classic', label: 'Классические', emoji: '🍮' },
  { id: 'berries', label: 'Ягодные', emoji: '🫐' },
  { id: 'chocolate', label: 'Шоколадные', emoji: '🍫' },
  { id: 'nuts', label: 'Ореховые', emoji: '🥜' },
  { id: 'caramel', label: 'Карамельные', emoji: '🍮' },
  { id: 'citrus', label: 'Цитрусовые', emoji: '🍋' },
  { id: 'vanilla', label: 'Ванильные', emoji: '🌼' },
  { id: 'coffee', label: 'Кофейные', emoji: '☕' },
  { id: 'exotic', label: 'Экзотические', emoji: '🥭' },
] as const

export const BUILDER_FILLINGS: BuilderFilling[] = [
  { id: 'raspberry', label: 'Малиновый конфитюр', price: 30_000, flavorGroup: 'berries', colorCode: '#c2314e' },
  { id: 'strawberry-basil', label: 'Клубника-базилик', price: 35_000, flavorGroup: 'berries', colorCode: '#d64550' },
  { id: 'cherry', label: 'Вишня в собственном соку', price: 25_000, flavorGroup: 'berries', colorCode: '#8b1e3c' },
  { id: 'salted-caramel', label: 'Солёная карамель', price: 30_000, flavorGroup: 'caramel', colorCode: '#c68a3f' },
  { id: 'ganache', label: 'Шоколадный ганаш', price: 25_000, flavorGroup: 'chocolate', colorCode: '#4a2418' },
  { id: 'nut-nougat', label: 'Ореховая нуга', price: 35_000, flavorGroup: 'nuts', colorCode: '#6b4423' },
  { id: 'pistachio', label: 'Фисташковый крем', price: 40_000, flavorGroup: 'nuts', colorCode: '#93b874' },
  { id: 'lemon-curd', label: 'Лимонный курд', price: 25_000, flavorGroup: 'citrus', colorCode: '#e8c34a' },
  { id: 'orange-bavarois', label: 'Апельсиновое баваруа', price: 30_000, flavorGroup: 'citrus', colorCode: '#d97b29' },
  { id: 'vanilla-milk', label: 'Ванильный молочный', price: 20_000, flavorGroup: 'vanilla', colorCode: '#f3e5c0' },
  { id: 'coffee-mousse', label: 'Кофейный мусс', price: 30_000, flavorGroup: 'coffee', colorCode: '#7b5138' },
  { id: 'mango-passion', label: 'Манго-маракуйя', price: 40_000, flavorGroup: 'exotic', colorCode: '#e8a13c' },
]

// ---------- Покрытия ----------

export const BUILDER_COATINGS: BuilderOption[] = [
  { id: 'cream-cheese', label: 'Крем-чиз', emoji: '🥛', price: 0, description: 'Классика: нежный сырковый крем' },
  { id: 'buttercream', label: 'Масляный крем', emoji: '🧈', price: 0, description: 'Плотный, хорошо держит форму' },
  { id: 'swiss-meringue', label: 'Швейцарская меренга', emoji: '☁️', price: 5_000, description: 'Лёгкий и шелковистый' },
  { id: 'ganache-coat', label: 'Ганаш', emoji: '🍫', price: 10_000, description: 'Глянцевый шоколадный слой' },
  { id: 'mastic', label: 'Мастика', emoji: '🎨', price: 15_000, description: 'Для сложных дизайнов и фигур' },
  { id: 'mirror-glaze', label: 'Зеркальная глазурь', emoji: '✨', price: 20_000, description: 'Эффектный глянец' },
]

// ---------- Декор ----------

export const BUILDER_DECORATIONS: BuilderOption[] = [
  { id: 'fresh-berries', label: 'Свежие ягоды', emoji: '🍓', price: 30_000 },
  { id: 'macarons', label: 'Макарунсы', emoji: '🌈', price: 40_000 },
  { id: 'chocolate-decor', label: 'Шоколадный декор', emoji: '🍫', price: 15_000 },
  { id: 'meringues', label: 'Меренги', emoji: '🤍', price: 20_000 },
  { id: 'flowers', label: 'Живые цветы', emoji: '🌸', price: 25_000 },
  { id: 'gold-leaf', label: 'Золотая поталь', emoji: '✨', price: 30_000 },
  { id: 'figurines', label: 'Фигурки', emoji: '🧸', price: 40_000 },
  { id: 'sprinkles', label: 'Посыпка', emoji: '🎉', price: 5_000 },
]

// ---------- Диетические ограничения (без цены — как в §5.1) ----------

export const BUILDER_DIETARY: BuilderDietary[] = [
  { id: 'no-sugar', label: 'Без сахара' },
  { id: 'gluten-free', label: 'Без глютена' },
  { id: 'no-nuts', label: 'Без орехов' },
  { id: 'no-lactose', label: 'Без лактозы' },
  { id: 'vegan', label: 'Веган' },
  { id: 'halal', label: 'Халяль' },
]

// ---------- Поводы, формы, ярусы ----------

export const BUILDER_OCCASIONS = [
  { id: 'birthday', label: 'День рождения', emoji: '🎂' },
  { id: 'wedding', label: 'Свадьба', emoji: '💍' },
  { id: 'kids', label: 'Детский праздник', emoji: '🎈' },
  { id: 'anniversary', label: 'Юбилей', emoji: '🥂' },
  { id: 'corporate', label: 'Корпоратив', emoji: '🏢' },
  { id: 'baby-shower', label: 'Baby shower', emoji: '🍼' },
  { id: 'graduation', label: 'Выпускной', emoji: '🎓' },
  { id: 'gender-reveal', label: 'Gender reveal', emoji: '🎀' },
  { id: 'valentines', label: '14 февраля', emoji: '❤️' },
  { id: 'just-because', label: 'Без повода', emoji: '☕' },
] as const

export const BUILDER_SHAPES: BuilderShape[] = [
  { id: 'round', label: 'Круглый', emoji: '⭕' },
  { id: 'square', label: 'Квадратный', emoji: '⬜' },
  { id: 'rectangle', label: 'Прямоугольный', emoji: '▬' },
  { id: 'heart', label: 'Сердце', emoji: '💗' },
  { id: 'number', label: 'Цифра / буква', emoji: '🔢' },
  { id: 'flower', label: 'Цветок', emoji: '🌺' },
  { id: 'multi', label: 'Разноформенный', emoji: '🧩' },
  { id: 'custom', label: 'Своя форма', emoji: '✏️' },
]

export const BUILDER_TIERS: BuilderTier[] = [
  { tiers: 1, label: 'Один ярус', hint: 'до 15 гостей' },
  { tiers: 2, label: 'Два яруса', hint: '15–30 гостей' },
  { tiers: 3, label: 'Три яруса', hint: '30–60 гостей' },
  { tiers: 4, label: 'Четыре яруса и больше', hint: '60+ гостей' },
]

/** Доплата за каждую порцию сверх минимальных (BUILDER_EXTRA_SERVINGS_RATE). */
export const BUILDER_EXTRA_SERVINGS_RATE = 18_000

// ---------- Геттеры ----------

export function getBuilderProductType(id: string): BuilderProductType | undefined {
  return BUILDER_PRODUCT_TYPES.find((t) => t.id === id)
}

export function getBuilderBase(id: string | null | undefined): BuilderOption | undefined {
  if (!id) return undefined
  return BUILDER_BASES.find((o) => o.id === id)
}

export function getBuilderFilling(id: string | null | undefined): BuilderFilling | undefined {
  if (!id) return undefined
  return BUILDER_FILLINGS.find((o) => o.id === id)
}

export function getBuilderCoating(id: string | null | undefined): BuilderOption | undefined {
  if (!id) return undefined
  return BUILDER_COATINGS.find((o) => o.id === id)
}

export function getBuilderDecoration(id: string): BuilderOption | undefined {
  return BUILDER_DECORATIONS.find((o) => o.id === id)
}

export function getBuilderDietary(id: string): BuilderDietary | undefined {
  return BUILDER_DIETARY.find((o) => o.id === id)
}

export function getBuilderShape(id: string | null | undefined): BuilderShape | undefined {
  if (!id) return undefined
  return BUILDER_SHAPES.find((o) => o.id === id)
}
