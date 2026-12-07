import { PrismaClient } from '@prisma/client'
import { randomBytes, scryptSync } from 'crypto'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const db = new PrismaClient()

// ============ Производственные карты начинок («Начинки.xlsx») ============
// Состав/технология (лист «упрощенный») и полные карты с граммовками
// (лист «Полный вариант»), спарсенные скриптом scripts/parse_fillings.py.
// Позиции нумеруются 1..46 и привязываются к FILLING_SEED по индексу.
type FillingCard = {
  num: number
  name: string
  intro: string
  composition: string
  technology: string
  cardTitle: string
  components: { title: string; lines: string[] }[]
  steps: string[]
  notes: string[]
}

const FILLING_CARDS: FillingCard[] = JSON.parse(
  readFileSync(resolve(__dirname, 'fillings-cards.json'), 'utf-8'),
) as FillingCard[]

// Явная привязка названия начинки в seed к номеру позиции в «Начинки.xlsx»
// (№18 и №24 — «Сметанный»: в seed он один, берём классический №18).
const FILLING_CARD_NUMS: Record<string, number> = {
  'Молочная девочка': 1,
  'Клубничные облака': 2,
  'Малиновый рай': 3,
  'Шоколадный бум': 4,
  'Лимонный пирог': 5,
  'Чёрный лес (вишня)': 6,
  'Карамельные бананы / шоколад': 7,
  'Ванильный пудинг': 8,
  'Персик / манго / маракуйя': 9,
  'Клубника / банан': 10,
  'Солёная карамель / шоколадный мусс': 11,
  'Ванильное мороженое': 12,
  'Апельсиновый шок с корицей': 13,
  'Кофейный': 14,
  'Миндальный': 15,
  'Красный бархат': 16,
  'Медовик': 17,
  'Сметанный': 18,
  'Муссовый (три шоколада)': 19,
  'Черничный': 20,
  'Наполеон': 21,
  'Рыжик': 22,
  'Клубника со сливками': 23,
  'Ореховый': 25,
  'Маковый': 26,
  'Рафаэло': 27,
  'Грушевый': 28,
  'Торт лесные ягоды': 29,
  'Сливочный': 30,
  'Карамельный': 31,
  'Прага': 32,
  'Шварцвальд': 33,
  'Панчо': 34,
  'Тирамису': 35,
  'Чизкейк': 36,
  'Десерт Павлова': 37,
  'Американский морковный': 38,
  'Птичье молоко': 39,
  'Фисташка / малина': 40,
  'Пряная вишня': 41,
  'Добош венгерский торт': 42,
  'Савоярди': 43,
  'Мильфей': 44,
  'Три молока': 45,
  'Карпатка': 46,
}

// ============ Галереи демо-товаров ============
// Главное фото уже в imageUrl; дополнительные — ракурсы одного изделия
// (разрез, вид сбоку/сверху, упаковка, текстура, декор). Максимум: 1 главное + 6 ракурсов.
const GALLERY_DIR = '/products/gallery'
const GALLERIES: Record<string, string[]> = {
  // Герой-товар: полный набор — главное + 6 ракурсов
  'Медовик «Классический»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_side.png`,
    `${GALLERY_DIR}/cake_classic_top.png`,
    `${GALLERY_DIR}/cake_classic_box.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
  ],
  'Свадебный торт «Ярусный»': [
    `${GALLERY_DIR}/cake_classic_side.png`,
    `${GALLERY_DIR}/cake_classic_top.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
    `${GALLERY_DIR}/cake_classic_box.png`,
  ],
  'Детский торт «Зоопарк»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_side.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
  ],
  'Бенто-торт «Мини-повод»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_box.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
  ],
  'Шоколадный торт «Трюфель»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
    `${GALLERY_DIR}/cake_classic_side.png`,
  ],
  'Торт без сахара «Лёгкий»': [
    `${GALLERY_DIR}/cake_classic_cut.png`,
    `${GALLERY_DIR}/cake_classic_decor.png`,
    `${GALLERY_DIR}/cake_classic_texture.png`,
  ],
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

async function main() {
  console.log('Заполнение базы демо-данными...')

  // Полная таксономия каталога: 24 категории товаров + 4 категории услуг (раздел 3.2 ТЗ)
  const categories = [
    { slug: 'cakes', name: 'Торты на заказ', emoji: '🎂', sortOrder: 1 },
    { slug: 'wedding', name: 'Свадебные торты', emoji: '💍', sortOrder: 2 },
    { slug: 'kids-cakes', name: 'Детские торты', emoji: '🎈', sortOrder: 3 },
    { slug: 'bento', name: 'Бенто-торты', emoji: '🍰', sortOrder: 4 },
    { slug: 'cupcakes', name: 'Капкейки', emoji: '🧁', sortOrder: 5 },
    { slug: 'pastries', name: 'Пирожные', emoji: '🍮', sortOrder: 6 },
    { slug: 'cheesecakes', name: 'Чизкейки', emoji: '🥮', sortOrder: 7 },
    { slug: 'tarts', name: 'Тарты и тарталетки', emoji: '🥧', sortOrder: 8 },
    { slug: 'pies', name: 'Пироги и киш', emoji: '🫓', sortOrder: 9 },
    { slug: 'rolls', name: 'Рулеты', emoji: '🌀', sortOrder: 10 },
    { slug: 'eclairs', name: 'Эклеры и профитроли', emoji: '🥖', sortOrder: 11 },
    { slug: 'macarons', name: 'Макаронс', emoji: '🌈', sortOrder: 12 },
    { slug: 'cookies', name: 'Печенье', emoji: '🍪', sortOrder: 13 },
    { slug: 'gingerbread', name: 'Пряники и пряничные наборы', emoji: '🖌️', sortOrder: 14 },
    { slug: 'chocolate', name: 'Шоколад и шоколадные изделия', emoji: '🍫', sortOrder: 15 },
    { slug: 'candy', name: 'Конфеты ручной работы', emoji: '🍬', sortOrder: 16 },
    { slug: 'zephyr', name: 'Зефир и маршмеллоу', emoji: '☁️', sortOrder: 17 },
    { slug: 'meringue', name: 'Меренговые изделия', emoji: '🪶', sortOrder: 18 },
    { slug: 'cup-desserts', name: 'Десерты в стаканчиках', emoji: '🥛', sortOrder: 19 },
    { slug: 'sets', name: 'Сладкие столы и наборы', emoji: '🎉', sortOrder: 20 },
    { slug: 'gift-boxes', name: 'Десертные боксы и подарочные наборы', emoji: '🎁', sortOrder: 20 },
    { slug: 'candy-bar', name: 'Сладкие столы / candy bar', emoji: '🏰', sortOrder: 21 },
    { slug: 'bakery', name: 'Выпечка и круассаны', emoji: '🥐', sortOrder: 22 },
    { slug: 'holiday-sets', name: 'Праздничные наборы', emoji: '🎉', sortOrder: 23 },
    { slug: 'diet', name: 'Диетические изделия', emoji: '🌱', sortOrder: 24 },
    { slug: 'services', name: 'Услуги праздника', emoji: '🎪', sortOrder: 25 },
    { slug: 'venues', name: 'Площадки для праздников', emoji: '🏛️', sortOrder: 26 },
    { slug: 'animators', name: 'Аниматоры', emoji: '🃏', sortOrder: 27 },
    { slug: 'catering', name: 'Кейтеринг', emoji: '🍽️', sortOrder: 28 },
  ]

  const catMap: Record<string, string> = {}
  for (const c of categories) {
    const cat = await db.category.upsert({ where: { slug: c.slug }, create: c, update: c })
    catMap[c.slug] = cat.id
  }

  const masters = [
    {
      email: 'anna@conditera.ru',
      name: 'Анна Ветрова',
      profile: {
        displayName: 'Кондитерская «У Ветровой»',
        city: 'Москва',
        about: 'Домашняя кондитерская с 2015 года. Торты на заказ любой сложности, натуральные ингредиенты, работаю с пищевыми ограничениями.',
        activityType: 'SELF_EMPLOYED',
        verified: true,
        minOrderKopecks: 400000,
        deliveryRadiusKm: 25,
        // платёжная волна: реквизиты прямого перевода (маршрут Б)
        bankDetails: 'Получатель: Анна Ветрова, Т-Банк, карта 2202 1577 9876 5432',
        paymentInstruction: 'Перевод на карту, номер заказа в комментарии',
        acceptPlatform: true,
        acceptDirectBank: true,
        acceptDirectCash: false,
        ratingAvg: 4.9,
        ratingCount: 46,
        ordersDone: 52,
      },
      products: [
        { slug: 'cakes', title: 'Медовик «Классический»', description: 'Торт по семейному рецепту: тонкие медовые коржи, крем на сливках 33% и сметане. Украшение — кремовые цветы и свежие ягоды.', composition: 'Мука, мёд, сметана, сливки, сахар, яйца, ваниль', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 280000, priceMaxKopecks: 450000, weightG: 1600, servings: 12, leadTimeDays: 2, storage: 'Хранить в холодильнике не более 48 часов', imageUrl: '/products/cake_classic.png', city: 'Москва', ordersCount: 18, ratingAvg: 4.9, ratingCount: 12 },
        { slug: 'cakes', title: 'Свадебный торт «Ярусный»', description: 'Трёхъярусный свадебный торт с живыми цветами и беле-пастельной палитрой. Консультация по дизайну включена, возможна дегустация начинки.', composition: 'Бисквит, сливочный крем, консервированные цветы', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 1200000, priceMaxKopecks: 2800000, weightG: 6000, servings: 40, leadTimeDays: 7, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/cake_wedding.png', city: 'Москва', ordersCount: 9, ratingAvg: 5.0, ratingCount: 7 },
        { slug: 'cookies', title: 'Набор пряников «Праздничный»', description: '8 расписных пряников ручной росписи в подарочном боксе. Разнообразие тематик: дни рождения, Новый год, корпоративные события.', composition: 'Мука, мёд, сливочное масло, сахарная глазурь', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 180000, weightG: 400, servings: 8, leadTimeDays: 3, storage: 'Хранить в сухом месте до 30 дней', imageUrl: '/products/ginger_cookies.png', city: 'Москва', ordersCount: 14, ratingAvg: 4.8, ratingCount: 11 },
      ],
    },
    {
      email: 'marina@conditera.ru',
      name: 'Марина Соколова',
      profile: {
        displayName: 'Студия «Сладкий уезд»',
        city: 'Москва',
        about: 'Кондитерская студия полного цикла. Детские торты, бенто, сладкие столы. Работаем с каждым проектом от эскиза до фотографии готового изделия.',
        activityType: 'STUDIO',
        verified: true,
        minOrderKopecks: 250000,
        deliveryRadiusKm: 30,
        ratingAvg: 4.7,
        ratingCount: 38,
        ordersDone: 41,
      },
      products: [
        { slug: 'cakes', title: 'Детский торт «Зоопарк»', description: 'Яркий детский торт с фигурками животных из мастики. Вся декорация съедобная, красители натуральные.', composition: 'Шоколадный бисквит, банановое пюре, крем-чиз, мастика', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 450000, priceMaxKopecks: 700000, weightG: 2200, servings: 15, leadTimeDays: 3, storage: 'Хранить в холодильнике не более 48 часов', imageUrl: '/products/cake_kids.png', city: 'Москва', ordersCount: 22, ratingAvg: 4.8, ratingCount: 15 },
        { slug: 'bento', title: 'Бенто-торт «Мини-повод»', description: 'Маленький торт на одного-двух человек в крафтовой коробке. Идеален для маленького повода: день рождения, благодарность, признание.', composition: 'Бисквит, крем-чиз, свежие ягоды', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 150000, weightG: 400, servings: 2, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/bento_cake.png', city: 'Москва', ordersCount: 31, ratingAvg: 4.9, ratingCount: 24 },
        { slug: 'sets', title: 'Сладкий стол «Праздник»', description: 'Готовый сладкий стол на 20 гостей: капкейки, пирожные, макарони, мини-торт. Включает сервировку и оформление.', composition: 'Ассортимент мини-десертов', allergens: 'Глютен, молочные продукты, яйца, орехи возможны', priceKopecks: 900000, priceMaxKopecks: 1500000, servings: 20, leadTimeDays: 5, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/candy_bar.png', city: 'Москва', ordersCount: 7, ratingAvg: 4.6, ratingCount: 5 },
        { slug: 'cupcakes', title: 'Капкейки «Ягодные»', description: 'Набор капкейков с кремовыми шапками и свежими ягодами. Ванильный бисквит, крем-чиз на сливках.', composition: 'Ванильный бисквит, крем-чиз, свежие ягоды', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 220000, weightG: 900, servings: 6, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/cupcakes.png', city: 'Москва', ordersCount: 19, ratingAvg: 4.7, ratingCount: 13 },
      ],
    },
    {
      email: 'viktor@conditera.ru',
      name: 'Виктор Ломов',
      profile: {
        displayName: 'Шоколадная мастерская «Ломов»',
        city: 'Санкт-Петербург',
        about: 'Ручной шоколад и конфеты. Бельгийские каллеты, натуральные начинки, авторские наборы к любому празднику.',
        activityType: 'IP',
        verified: false,
        minOrderKopecks: 300000,
        deliveryRadiusKm: 15,
        ratingAvg: 4.5,
        ratingCount: 21,
        ordersDone: 23,
      },
      products: [
        { slug: 'chocolate', title: 'Набор конфет ручной работы «Ассорти»', description: '12 конфет ручной работы: карамель, пралине, ганаш на тёмном, молочном и белом шоколаде. Подарочная упаковка и открытка.', composition: 'Шоколад, сливки, орехи, фруктовые пюре', allergens: 'Молочные продукты, орехи, соя', priceKopecks: 320000, weightG: 300, servings: 12, leadTimeDays: 2, storage: 'Хранить при температуре 16-18°C', imageUrl: '/products/chocolate_set.png', city: 'Санкт-Петербург', ordersCount: 11, ratingAvg: 4.5, ratingCount: 8 },
        { slug: 'chocolate', title: 'Шоколадный торт «Трюфель»', description: 'Насыщенный шоколадный торт с ганашем и трюфельной глазурью. Для настоящих ценителей тёмного шоколада.', composition: 'Тёмный шоколад 70%, сливки, какао, бисквит', allergens: 'Глютен, молочные продукты, яйца, соя', priceKopecks: 390000, weightG: 1400, servings: 10, leadTimeDays: 2, storage: 'Хранить в холодильнике не более 48 часов', imageUrl: '/products/cake_classic.png', city: 'Санкт-Петербург', ordersCount: 5, ratingAvg: 4.6, ratingCount: 4 },
        { slug: 'candy', title: 'Конфеты ручной работы «Пралине»', description: 'Набор из 16 конфет с пралине и карамелью на миндальном тесте. Расписаны вручную какао-маслом.', composition: 'Шоколад, орехи, карамель, какао-масло', allergens: 'Молочные продукты, орехи, соя', priceKopecks: 260000, weightG: 400, servings: 16, leadTimeDays: 3, storage: 'Хранить при температуре 16-18°C', imageUrl: '/products/candy.png', city: 'Санкт-Петербург', ordersCount: 6, ratingAvg: 4.7, ratingCount: 5 },
        { slug: 'gift-boxes', title: 'Подарочный бокс «Сладкий уезд»', description: 'Подарочная коробка с макаронс, конфетами и мини-зефиром. Открытка с личным текстом включена.', composition: 'Ассорти десертов ручной работы', allergens: 'Молочные продукты, орехи, глютен', priceKopecks: 280000, priceMaxKopecks: 420000, weightG: 900, servings: 8, leadTimeDays: 2, storage: 'Хранить в холодильнике до 72 часов', imageUrl: '/products/gift_box.png', city: 'Санкт-Петербург', ordersCount: 9, ratingAvg: 4.8, ratingCount: 7 },
      ],
    },
    {
      email: 'elena@conditera.ru',
      name: 'Елена Дорофеева',
      profile: {
        displayName: 'Кондитерская «Дорофеева и десерты»',
        city: 'Казань',
        about: 'Чизкейки, тарты, эклеры и макаронс. Европейская школа кондитерского искусства, работаю по французским рецептурам.',
        activityType: 'SELF_EMPLOYED',
        verified: true,
        minOrderKopecks: 180000,
        deliveryRadiusKm: 20,
        ratingAvg: 4.8,
        ratingCount: 27,
        ordersDone: 30,
      },
      products: [
        { slug: 'cheesecakes', title: 'Чизкейк «Нью-Йорк»', description: 'Классический чизкейк на песочной основе с ванилью и ягодным соусом. Готовится из сливочного сыра Филадельфия.', composition: 'Сливочный сыр, сливки, сахар, яйца, песочная основа', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 210000, weightG: 1200, servings: 10, leadTimeDays: 2, storage: 'Хранить в холодильнике не более 72 часов', imageUrl: '/products/cheesecake.png', city: 'Казань', ordersCount: 15, ratingAvg: 4.8, ratingCount: 9 },
        { slug: 'tarts', title: 'Тарталетки «Лимонные»', description: 'Набор из 6 тарталеток с лимонным курдом и итальянской меренгой. Свежий баланс кислинки и сладости.', composition: 'Песочное тесто, лимонный курд, меренга', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 165000, weightG: 600, servings: 6, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/tarts.png', city: 'Казань', ordersCount: 11, ratingAvg: 4.9, ratingCount: 6 },
        { slug: 'eclairs', title: 'Эклеры «Шоколадные»', description: 'Набор из 9 эклеров с кремом патисьер и шоколадной глазурью. Классическая французская технология.', composition: 'Заварное тесто, молочный крем, шоколад', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 190000, weightG: 700, servings: 9, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/eclairs.png', city: 'Казань', ordersCount: 8, ratingAvg: 4.7, ratingCount: 5 },
        { slug: 'macarons', title: 'Макаронс «Пастель»', description: 'Набор из 12 макаронс в пастельной палитре: фисташка, малина, соленая карамель, ваниль, лимон, лаванда.', composition: 'Миндальная мука, меренга, ганаш', allergens: 'Молочные продукты, орехи, яйца', priceKopecks: 240000, weightG: 480, servings: 12, leadTimeDays: 2, storage: 'Хранить в холодильнике до 48 часов', imageUrl: '/products/macarons.png', city: 'Казань', ordersCount: 13, ratingAvg: 4.9, ratingCount: 8 },
      ],
    },
    {
      email: 'sofia@conditera.ru',
      name: 'Софья Крайнова',
      profile: {
        displayName: 'Семейная пекарня «Крайновы»',
        city: 'Нижний Новгород',
        about: 'Домашняя пекарня: пироги, рулеты, круассаны, зефир и меренга. Всё из свежих локальных продуктов.',
        activityType: 'INDIVIDUAL',
        verified: true,
        minOrderKopecks: 120000,
        deliveryRadiusKm: 18,
        ratingAvg: 4.6,
        ratingCount: 19,
        ordersDone: 24,
      },
      products: [
        { slug: 'pies', title: 'Ягодный пирог «Дачный»', description: 'Открытый пирог с сезонными ягодами и песочной крошкой. Возможны замороженные ягоды зимой.', composition: 'Мука, сливочное масло, ягоды, сахар', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 130000, weightG: 1000, servings: 8, leadTimeDays: 1, storage: 'Хранить в сухом месте до 24 часов', imageUrl: '/products/pies.png', city: 'Нижний Новгород', ordersCount: 10, ratingAvg: 4.6, ratingCount: 7 },
        { slug: 'rolls', title: 'Рулет «Ягодный вихрь»', description: 'Бисквитный рулет со сливочным кремом и ягодным пюре. Гибкий бисквит, плотная скрутка без трещин.', composition: 'Бисквит, сливки, ягодное пюре', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 110000, weightG: 700, servings: 6, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/rolls.png', city: 'Нижний Новгород', ordersCount: 7, ratingAvg: 4.7, ratingCount: 4 },
        { slug: 'bakery', title: 'Круассаны «К чаю»', description: 'Набор из 6 слоёных круассанов на закваске с французским маслом. Выпекаем утром в день доставки.', composition: 'Пшеничная мука, французское масло, закваска', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 95000, weightG: 540, servings: 6, leadTimeDays: 1, storage: 'Лучше всего в день выпечки', imageUrl: '/products/croissant.png', city: 'Нижний Новгород', ordersCount: 12, ratingAvg: 4.8, ratingCount: 6 },
        { slug: 'zephyr', title: 'Зефир «Яблочный»', description: 'Набор зефира на натуральном яблочном пюре: классический, ягодный, с какао. 12 штук в коробке.', composition: 'Яблочное пюре, сахар, агар, белок', allergens: 'Яйца', priceKopecks: 85000, weightG: 480, servings: 12, leadTimeDays: 1, storage: 'Хранить в сухом месте до 5 дней', imageUrl: '/products/zephyr.png', city: 'Нижний Новгород', ordersCount: 9, ratingAvg: 4.7, ratingCount: 5 },
        { slug: 'meringue', title: 'Меренговый рулет', description: 'Воздушный меренговый рулет с кремом и свежими ягодами. Нежная текстура, хрустящая корочка.', composition: 'Белок, сахар, сливки, ягоды', allergens: 'Молочные продукты, яйца', priceKopecks: 125000, weightG: 600, servings: 6, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/meringue.png', city: 'Нижний Новгород', ordersCount: 5, ratingAvg: 4.8, ratingCount: 3 },
        { slug: 'cup-desserts', title: 'Десерты в стаканчиках «Слои»', description: 'Набор из 6 стаканчиков: тирамису, панна-котта, чизкейк-слои с ягодами. Удобно для вечеринки.', composition: 'Сливки, mascarpone, ягоды, бисквит', allergens: 'Глютен, молочные продукты, яйца', priceKopecks: 150000, weightG: 900, servings: 6, leadTimeDays: 1, storage: 'Хранить в холодильнике не более 36 часов', imageUrl: '/products/cup_dessert.png', city: 'Нижний Новгород', ordersCount: 11, ratingAvg: 4.6, ratingCount: 6 },
      ],
    },
    {
      email: 'galina@conditera.ru',
      name: 'Галина Праздник',
      profile: {
        displayName: 'Агентство «Праздник в уезде»',
        city: 'Москва',
        about: 'Организация праздников под ключ: площадки, аниматоры и кейтеринг. Работаем с частными и корпоративными клиентами.',
        activityType: 'IP',
        verified: true,
        minOrderKopecks: 300000,
        deliveryRadiusKm: 50,
        ratingAvg: 4.7,
        ratingCount: 33,
        ordersDone: 38,
      },
      products: [
        { slug: 'venues', title: 'Банкетный зал «Усадьба»', description: 'Светлый зал на 60 гостей с панорамными окнами, сценой и кухней для кейтеринга. Есть парковка и зона для фотосессии.', composition: 'Аренда зала, доступ к кухне, парковка', allergens: '', priceKopecks: 1500000, priceMaxKopecks: 3000000, servings: 60, leadTimeDays: 7, storage: '', imageUrl: '/products/venue.png', city: 'Москва', ordersCount: 6, ratingAvg: 4.8, ratingCount: 4 },
        { slug: 'catering', title: 'Сладкий кейтеринг на праздник', description: 'Выездной сладкий стол с сервировкой и обслуживанием: 5 видов десертов, напитки, декор в стиле события.', composition: 'Ассорти десертов, сервировка, персонал', allergens: 'Возможны орехи, молочные продукты, глютен', priceKopecks: 1200000, priceMaxKopecks: 2500000, servings: 30, leadTimeDays: 5, storage: '', imageUrl: '/products/catering.png', city: 'Москва', ordersCount: 8, ratingAvg: 4.7, ratingCount: 5 },
        { slug: 'animators', title: 'Анимационная программа «Сказочный уезд»', description: 'Часовая интерактивная программа с двумя аниматорами: игры, конкурсы, аквагрим и дискотека. Костюмы персонажей на выбор.', composition: '2 аниматора, реквизит, аквагрим', allergens: '', priceKopecks: 450000, priceMaxKopecks: 700000, servings: 15, leadTimeDays: 3, storage: '', imageUrl: '/products/candy_bar.png', city: 'Москва', ordersCount: 14, ratingAvg: 4.9, ratingCount: 10 },
        { slug: 'services', title: 'Выездной кондитер на праздник', description: 'Живая кондитерская шоу-программа: мастер готовит десерты при гостях, оформляет сладкий стол и проводит дегустацию. Формат выездной услуги с оборудованием и расходниками.', composition: 'Выезд мастера, оборудование, ингредиенты, сервировка', allergens: 'Возможны глютен, молочные продукты, орехи, яйца', priceKopecks: 800000, priceMaxKopecks: 1500000, servings: 25, leadTimeDays: 5, storage: '', imageUrl: '/products/candy_bar.png', city: 'Москва', ordersCount: 5, ratingAvg: 4.8, ratingCount: 4 },
      ],
    },
    {
      email: 'daria@conditera.ru',
      name: 'Дарья Мельник',
      profile: {
        displayName: 'Кондитерская «Мельник»',
        city: 'Екатеринбург',
        about: 'Пирожные, печенье и полезные десерты: без сахара, без глютена, веган-варианты. Каждый состав честно указан в карточке.',
        activityType: 'SELF_EMPLOYED',
        verified: true,
        minOrderKopecks: 100000,
        deliveryRadiusKm: 25,
        ratingAvg: 4.7,
        ratingCount: 24,
        ordersDone: 28,
      },
      products: [
        { slug: 'pastries', title: 'Эклеры мини-ассорти «Патисьер»', description: 'Коробка из 12 мини-пирожных: эклеры с ванильным, фисташковым и кофейным кремом. Порционные, удобно угощать гостей.', composition: 'Заварное тесто, крем патисьер, фисташковая паста, кофе', allergens: 'Глютен, молочные продукты, яйца, орехи', priceKopecks: 175000, weightG: 600, servings: 12, leadTimeDays: 2, storage: 'Хранить в холодильнике не более 24 часов', imageUrl: '/products/eclairs.png', city: 'Екатеринбург', ordersCount: 9, ratingAvg: 4.7, ratingCount: 5 },
        { slug: 'cookies', title: 'Печенье «Овсяно-клюквенное»', description: 'Набор из 15 мягких овсяных печений с клюквой и белым шоколадом. Готовим на сливочном масле без маргарина.', composition: 'Овсяная мука, масло, клюква, белый шоколад', allergens: 'Глютен, молочные продукты', priceKopecks: 95000, weightG: 600, servings: 15, leadTimeDays: 1, storage: 'Хранить в сухом месте до 7 дней', imageUrl: '/products/ginger_cookies.png', city: 'Екатеринбург', ordersCount: 12, ratingAvg: 4.8, ratingCount: 7 },
        { slug: 'holiday-sets', title: 'Праздничный набор «Уездный вечер»', description: 'Подарочный набор: капкейки, мини-чизкейки и макаронс в праздничной упаковке с лентой и открыткой. Отличный вариант для семейного застолья.', composition: 'Ассорти десертов, праздничная упаковка', allergens: 'Глютен, молочные продукты, яйца, орехи', priceKopecks: 320000, priceMaxKopecks: 480000, weightG: 1200, servings: 10, leadTimeDays: 3, storage: 'Хранить в холодильнике не более 48 часов', imageUrl: '/products/gift_box.png', city: 'Екатеринбург', ordersCount: 8, ratingAvg: 4.9, ratingCount: 6 },
        { slug: 'diet', title: 'Торт без сахара «Лёгкий»', description: 'Бисквитный торт на эритрите с йогуртовым кремом и свежими ягодами. Подходит тем, кто ограничивает сахар. Состав и калорийность указаны честно.', composition: 'Миндальная мука, эритрит, йогурт, ягоды', allergens: 'Молочные продукты, яйца, орехи', priceKopecks: 240000, weightG: 1400, servings: 10, leadTimeDays: 2, storage: 'Хранить в холодильнике не более 36 часов', imageUrl: '/products/bento_cake.png', city: 'Екатеринбург', ordersCount: 10, ratingAvg: 4.6, ratingCount: 8 },
      ],
    },
  ]

  const masterIds: Record<string, string> = {}

  for (const m of masters) {
    let user = await db.user.findUnique({ where: { email: m.email } })
    if (!user) {
      user = await db.user.create({
        data: {
          email: m.email,
          passwordHash: hashPassword('conditera123'),
          name: m.name,
          city: m.profile.city,
          role: 'CONFECTIONER',
          profile: { create: m.profile },
        },
      })
    } else {
      // профиль обновляем и для существующих мастеров: сид дополняется волнами
      // (платёжные реквизиты, настройки приёма способов оплаты)
      await db.confectionerProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...m.profile },
        update: m.profile,
      })
    }
    masterIds[m.email] = user.id
    for (const p of m.products) {
      const exists = await db.product.findFirst({ where: { confectionerId: user.id, title: p.title } })
      if (!exists) {
        await db.product.create({
          data: {
            confectionerId: user.id,
            categoryId: catMap[p.slug],
            title: p.title,
            description: p.description,
            composition: p.composition,
            allergens: p.allergens,
            priceKopecks: p.priceKopecks,
            priceMaxKopecks: p.priceMaxKopecks ?? null,
            weightG: p.weightG ?? null,
            servings: p.servings ?? null,
            leadTimeDays: p.leadTimeDays,
            storage: p.storage ?? null,
            imageUrl: p.imageUrl,
            imagesJson: JSON.stringify([p.imageUrl, ...(GALLERIES[p.title] ?? [])]),
            city: p.city,
            ordersCount: p.ordersCount ?? 0,
            ratingAvg: p.ratingAvg ?? 0,
            ratingCount: p.ratingCount ?? 0,
          },
        })
      }
    }
  }

  // демо-покупатель
  let buyer = await db.user.findUnique({ where: { email: 'buyer@conditera.ru' } })
  if (!buyer) {
    buyer = await db.user.create({
      data: {
        email: 'buyer@conditera.ru',
        passwordHash: hashPassword('buyer12345'),
        name: 'Ольга Петрова',
        city: 'Москва',
        role: 'BUYER',
      },
    })
  }

  // админ
  let admin = await db.user.findUnique({ where: { email: 'admin@conditera.ru' } })
  if (!admin) {
    admin = await db.user.create({
      data: {
        email: 'admin@conditera.ru',
        passwordHash: hashPassword('admin12345'),
        name: 'Администратор платформы',
        role: 'ADMIN',
      },
    })
  }

  // расширенные роли — демонстрация хаба кабинетов (dashboard-extra)
  const extraAccounts = [
    { email: 'support@conditera.ru', name: 'Оператор поддержки', role: 'SUPPORT', password: 'support12345' },
    { email: 'courier@conditera.ru', name: 'Игорь Доставкин', role: 'COURIER', password: 'courier12345' },
    { email: 'animators@conditera.ru', name: 'Агентство «Праздник в дом»', role: 'ANIMATOR_AGENCY', password: 'animators12345' },
    { email: 'venue@conditera.ru', name: 'Площадка «Лофт Чердак»', role: 'SUPPLIER', password: 'venue12345' },
  ]
  for (const acc of extraAccounts) {
    const exists = await db.user.findUnique({ where: { email: acc.email } })
    if (!exists) {
      await db.user.create({
        data: {
          email: acc.email,
          passwordHash: hashPassword(acc.password),
          name: acc.name,
          role: acc.role,
        },
      })
    }
  }

  // ============ УСЛУГИ И ТОВАРЫ ПОСТАВЩИКОВ (волна 7) ============
  const animatorsUser = await db.user.findUnique({ where: { email: 'animators@conditera.ru' } })
  const venueUser = await db.user.findUnique({ where: { email: 'venue@conditera.ru' } })
  if (animatorsUser) {
    await db.service.upsert({
      where: { id: 'svc-seed-animators' },
      create: {
        id: 'svc-seed-animators',
        ownerUserId: animatorsUser.id,
        kind: 'ANIMATOR_PROGRAM',
        title: 'Анимационная программа «Сказочный праздник»',
        description: 'Часовая программа с играми, конкурсами и мастер-классом: 2 аниматора в костюмах.',
        priceKopecks: 1200000,
        durationMin: 90,
        city: 'Москва',
      },
      update: {},
    })
  }
  if (venueUser) {
    await db.service.upsert({
      where: { id: 'svc-seed-venue' },
      create: {
        id: 'svc-seed-venue',
        ownerUserId: venueUser.id,
        kind: 'VENUE',
        title: 'Лофт для детского праздника (2 часа)',
        description: 'Просторный лофт на 30 гостей: зона для аниматора, кухня, проектор.',
        priceKopecks: 600000,
        durationMin: 120,
        city: 'Москва',
      },
      update: {},
    })
    // товары поставщика для закупок кондитеров
    const items = [
      { title: 'Сливки 33% (демо)', unit: 'л', priceKopecks: 45000, stockQty: 200 },
      { title: 'Мука пшеничная в/с (демо)', unit: 'кг', priceKopecks: 6000, stockQty: 500 },
    ]
    for (const it of items) {
      const exists = await db.supplierItem.findFirst({ where: { supplierId: venueUser.id, title: it.title } })
      if (!exists) {
        await db.supplierItem.create({ data: { supplierId: venueUser.id, ...it } })
      }
    }
  }

  // ============ КАТАЛОГ НАЧИНОК ============
  // Платформенный справочник (confectionerId = null): у кондитера может быть
  // 50+ видов, поэтому каталог живёт в БД. variantsJson — варианты на выбор,
  // basesJson — рекомендуемые основы (id из BUILDER_BASES).
  const FILLING_SEED: {
    name: string
    flavorGroup: string
    description?: string
    variants?: string[]
    bases?: string[]
    priceKopecks?: number
    colorCode?: string
  }[] = [
    { name: 'Молочная девочка', flavorGroup: 'vanilla', description: 'Нежный молочный крем с ягодным слоем', variants: ['Малина', 'Вишня', 'Клубника'], bases: ['biscuit-vanilla', 'biscuit-chocolate'], priceKopecks: 25_000, colorCode: '#f3e5c0' },
    { name: 'Клубничные облака', flavorGroup: 'berries', description: 'Клубничное пюре и воздушный крем', priceKopecks: 30_000, colorCode: '#d64550' },
    { name: 'Малиновый рай', flavorGroup: 'berries', description: 'Малиновый конфитюр со сливками', priceKopecks: 30_000, colorCode: '#c2314e' },
    { name: 'Шоколадный бум', flavorGroup: 'chocolate', description: 'Двойной шоколадный мусс и ганаш', priceKopecks: 30_000, colorCode: '#4a2418' },
    { name: 'Лимонный пирог', flavorGroup: 'citrus', description: 'Лимонный курд с песочной крошкой', priceKopecks: 25_000, colorCode: '#e8c34a' },
    { name: 'Чёрный лес (вишня)', flavorGroup: 'chocolate', description: 'Шоколадные коржи, вишня, взбитые сливки', priceKopecks: 35_000, colorCode: '#8b1e3c' },
    { name: 'Карамельные бананы / шоколад', flavorGroup: 'caramel', description: 'Карамелизированные бананы', variants: ['Шоколад'], priceKopecks: 30_000, colorCode: '#c68a3f' },
    { name: 'Ванильный пудинг', flavorGroup: 'vanilla', description: 'Крем на настоящей ванили', priceKopecks: 20_000, colorCode: '#f7ecd2' },
    { name: 'Персик / манго / маракуйя', flavorGroup: 'exotic', description: 'Тропический микс, молочный бисквит', variants: ['Персик', 'Манго', 'Маракуйя'], bases: ['biscuit-vanilla'], priceKopecks: 40_000, colorCode: '#e8a13c' },
    { name: 'Клубника / банан', flavorGroup: 'berries', description: 'Фруктовое ассорти, шоколадный бисквит', variants: ['Клубника', 'Банан'], bases: ['biscuit-chocolate'], priceKopecks: 30_000, colorCode: '#e06a7e' },
    { name: 'Солёная карамель / шоколадный мусс', flavorGroup: 'caramel', description: 'Солёная карамель, шоколадный бисквит', variants: ['Шоколадный мусс'], bases: ['biscuit-chocolate'], priceKopecks: 35_000, colorCode: '#b8762f' },
    { name: 'Ванильное мороженое', flavorGroup: 'vanilla', description: 'Пломбирный крем, молочный бисквит', bases: ['biscuit-vanilla'], priceKopecks: 20_000, colorCode: '#f5f0e1' },
    { name: 'Апельсиновый шок с корицей', flavorGroup: 'citrus', description: 'Апельсин и корица — чаще к Новому году', priceKopecks: 30_000, colorCode: '#d97b29' },
    { name: 'Кофейный', flavorGroup: 'coffee', description: 'Кофейный крем на эспрессо', priceKopecks: 25_000, colorCode: '#7b5138' },
    { name: 'Миндальный', flavorGroup: 'nuts', description: 'Миндальная мука и миндальный крем', priceKopecks: 35_000, colorCode: '#e3c9a8' },
    { name: 'Красный бархат', flavorGroup: 'classic', description: 'Классика с вишней / малиной на выбор', variants: ['Вишня', 'Малина', 'Классика'], priceKopecks: 30_000, colorCode: '#a3312e' },
    { name: 'Медовик', flavorGroup: 'classic', description: 'Медовые коржи, крем на выбор', variants: ['Карамельный', 'Шоколадный', 'Классика'], priceKopecks: 20_000, colorCode: '#d9a441' },
    { name: 'Сметанный', flavorGroup: 'classic', description: 'Домашний сметанный крем', priceKopecks: 15_000, colorCode: '#f2e8dc' },
    { name: 'Муссовый (три шоколада)', flavorGroup: 'chocolate', description: 'Белый, молочный и тёмный шоколад', priceKopecks: 40_000, colorCode: '#5c3a26' },
    { name: 'Черничный', flavorGroup: 'berries', description: 'Черничное пюре, шоколадный бисквит', bases: ['biscuit-chocolate'], priceKopecks: 30_000, colorCode: '#4a3a6b' },
    { name: 'Наполеон', flavorGroup: 'classic', description: 'Слоёные коржи и заварной крем', priceKopecks: 25_000, colorCode: '#efe3c8' },
    { name: 'Рыжик', flavorGroup: 'classic', description: 'Медово-сметанная классика', priceKopecks: 20_000, colorCode: '#df9a4b' },
    { name: 'Клубника со сливками', flavorGroup: 'berries', description: 'Свежая клубника, сливочный крем', priceKopecks: 30_000, colorCode: '#e2697c' },
    { name: 'Ореховый', flavorGroup: 'nuts', description: 'Ореховое ассорти и крем', priceKopecks: 30_000, colorCode: '#8a5a33' },
    { name: 'Маковый', flavorGroup: 'classic', description: 'Маковое зерно в креме', priceKopecks: 20_000, colorCode: '#3d3d4e' },
    { name: 'Рафаэло', flavorGroup: 'nuts', description: 'Кокос и миндаль, белый шоколад', priceKopecks: 35_000, colorCode: '#f7f3ea' },
    { name: 'Грушевый', flavorGroup: 'classic', description: 'Карамельная груша в креме', priceKopecks: 25_000, colorCode: '#d9c37e' },
    { name: 'Торт лесные ягоды', flavorGroup: 'berries', description: 'Черника, ежевика, брусника', priceKopecks: 35_000, colorCode: '#5b3a5e' },
    { name: 'Сливочный', flavorGroup: 'vanilla', description: 'Классические сливки 33%', priceKopecks: 15_000, colorCode: '#faf4ea' },
    { name: 'Карамельный', flavorGroup: 'caramel', description: 'Карамельный крем, карамельный бисквит', bases: ['biscuit-vanilla'], priceKopecks: 25_000, colorCode: '#c07f36' },
    { name: 'Прага', flavorGroup: 'chocolate', description: 'Шоколадный бисквит и коньячный крем', priceKopecks: 30_000, colorCode: '#3e2214' },
    { name: 'Шварцвальд', flavorGroup: 'chocolate', description: 'Тёмный шоколад, вишня, крем-чиз', priceKopecks: 35_000, colorCode: '#2f1a12' },
    { name: 'Панчо', flavorGroup: 'classic', description: 'Сметанный крем, ананас / персик на выбор', variants: ['Ананас', 'Персик'], priceKopecks: 25_000, colorCode: '#e8d3b3' },
    { name: 'Тирамису', flavorGroup: 'coffee', description: 'Маскарпоне, савоярди, эспрессо', priceKopecks: 35_000, colorCode: '#8a6a4f' },
    { name: 'Чизкейк', flavorGroup: 'classic', description: 'Сырный слой на песочной основе', bases: ['cheesecake'], priceKopecks: 30_000, colorCode: '#f0e0be' },
    { name: 'Десерт Павлова', flavorGroup: 'berries', description: 'Меренга, крем, свежие ягоды', priceKopecks: 30_000, colorCode: '#f5e9ef' },
    { name: 'Американский морковный', flavorGroup: 'classic', description: 'Морковный бисквит, крем-чиз', priceKopecks: 25_000, colorCode: '#c47a2b' },
    { name: 'Птичье молоко', flavorGroup: 'classic', description: 'Суфле на агар-агаре', priceKopecks: 30_000, colorCode: '#f8f3df' },
    { name: 'Фисташка / малина', flavorGroup: 'nuts', description: 'Фисташковый крем и малина', variants: ['Малина'], priceKopecks: 40_000, colorCode: '#93b874' },
    { name: 'Пряная вишня', flavorGroup: 'berries', description: 'Вишня со специями', priceKopecks: 30_000, colorCode: '#7e2138' },
    { name: 'Добош венгерский торт', flavorGroup: 'caramel', description: 'Шесть тонких коржей и карамельный крем', priceKopecks: 35_000, colorCode: '#a8683a' },
    { name: 'Савоярди', flavorGroup: 'classic', description: 'Бисквитное печенье в креме', priceKopecks: 20_000, colorCode: '#e8d8b0' },
    { name: 'Мильфей', flavorGroup: 'classic', description: 'Слоёные листы и крем-патисьер', priceKopecks: 30_000, colorCode: '#f1e6cf' },
    { name: 'Три молока', flavorGroup: 'vanilla', description: 'Бисквит, пропитанный тремя видами молока', priceKopecks: 25_000, colorCode: '#f6ecd9' },
    { name: 'Карпатка', flavorGroup: 'classic', description: 'Слоёные медово-безе коржи с заварным кремом', priceKopecks: 25_000, colorCode: '#dfb98a' },
  ]

  console.log(`Начинки: ${FILLING_SEED.length} позиций (техкарты: ${FILLING_CARDS.length})...`)
  for (let i = 0; i < FILLING_SEED.length; i++) {
    const f = FILLING_SEED[i]
    // Производственная карта из «Начинки.xlsx»: привязка по явной карте
    // названий (FILLING_CARD_NUMS), а не по индексу — в seed позиция
    // «Сметанный» одна (№18/№24 в исходнике дублируются).
    const cardNum = FILLING_CARD_NUMS[f.name]
    const card = cardNum ? FILLING_CARDS.find((c) => c.num === cardNum) : undefined
    const cardJson = card
      ? JSON.stringify({
          intro: card.intro,
          cardTitle: card.cardTitle,
          components: card.components,
          steps: card.steps,
          notes: card.notes,
        })
      : null
    const data = {
      name: f.name,
      description: f.description ?? null,
      flavorGroup: f.flavorGroup,
      variantsJson: f.variants ? JSON.stringify(f.variants) : null,
      basesJson: f.bases ? JSON.stringify(f.bases) : null,
      composition: card?.composition || null,
      technology: card?.technology || null,
      cardJson,
      priceKopecks: f.priceKopecks ?? 0,
      colorCode: f.colorCode ?? '#e8d9c5',
      sortOrder: i + 1,
      isActive: true,
    }
    await db.filling.upsert({ where: { name: f.name }, create: data, update: data })
  }

  console.log('Демо-данные готовы.')
  console.log('Покупатель: buyer@conditera.ru / buyer12345')
  console.log('Кондитер: anna@conditera.ru / conditera123')
  console.log('Админ: admin@conditera.ru / admin12345')
  console.log('Поддержка: support@conditera.ru / support12345')
  console.log('Курьер: courier@conditera.ru / courier12345')

  // Ремаппинг существующих демо-изделий на актуальную таксономию
  const remap: { title: string; slug: string }[] = [
    { title: 'Свадебный торт «Ярусный»', slug: 'wedding' },
    { title: 'Детский торт «Зоопарк»', slug: 'kids-cakes' },
    { title: 'Сладкий стол «Праздник»', slug: 'candy-bar' },
    { title: 'Набор пряников «Праздничный»', slug: 'gingerbread' },
    { title: 'Медовик «Классический»', slug: 'cakes' },
    { title: 'Бенто-торт «Мини-повод»', slug: 'bento' },
    { title: 'Капкейки «Ягодные»', slug: 'cupcakes' },
    { title: 'Набор конфет ручной работы «Ассорти»', slug: 'chocolate' },
    { title: 'Шоколадный торт «Трюфель»', slug: 'chocolate' },
    { title: 'Анимационная программа «Сказочный уезд»', slug: 'animators' },
  ]
  for (const r of remap) {
    const cat = catMap[r.slug]
    if (!cat) continue
    await db.product.updateMany({ where: { title: r.title }, data: { categoryId: cat } })
  }

  // Удаляем устаревшие пустые категории прежней таксономии
  for (const slug of ['sets', 'decor', 'ingredients']) {
    const old = await db.category.findUnique({ where: { slug }, include: { _count: { select: { products: true } } } })
    if (old && old._count.products === 0) {
      await db.category.delete({ where: { slug } })
    }
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => db.$disconnect())
