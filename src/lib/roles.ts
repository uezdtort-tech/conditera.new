// ============ РЕЕСТР РОЛЕЙ CONDITERA (источник истины) ============
// Канон: docs/domain/rbac-matrix.md + docs/domain/roles-profiles-dashboards.md.
// 30 именованных ролей. Фактическая роль пользователя хранится в User.role
// (строка), поэтому значения реестра — единственно допустимые значения поля.
//
// Кабинет выбирается по карте dashboardViewByRole: базовые роли получают
// полноценные кабинеты, расширенные и нишевые — хаб «dashboard-extra»
// (описание роли, доступные разделы, дорожная карта), сервисные роли
// UI-кабинета не имеют.

export const ROLES = [
  // ---- базовые (5 кабинетов фазы 1) ----
  'BUYER',
  'CONFECTIONER',
  'SUPPLIER',
  'COURIER',
  'ADMIN',
  'SUPER_ADMIN',
  // ---- модерация (3) ----
  'MODERATOR',
  'SUPPORT',
  'GUEST',
  // ---- расширенные (11) ----
  'BLOGGER',
  'TASTER',
  'FRANCHISEE',
  'NUTRITIONIST',
  'CORPORATE_CLIENT',
  'COPYWRITER',
  'FOOD_SERVICE',
  'EVENT_ORGANIZER',
  'PICKUP_POINT',
  'WHOLESALER',
  'RECIPE_DEVELOPER',
  // ---- нишевые (8) ----
  'QUALITY_INSPECTOR',
  'CERTIFICATION_AGENT',
  'VENUE_OWNER',
  'ANIMATOR_AGENCY',
  'RECREATION_CENTER',
  'KIDS_CLUB',
  'INSPECTOR',
  'LOYALTY_PARTNER',
  // ---- прочие ----
  'STUDIO',
  'AI_ASSISTANT',
] as const

export type AppRole = (typeof ROLES)[number]

export type RoleGroup = 'base' | 'moderation' | 'extended' | 'niche' | 'service'

export type DashboardView =
  | 'dashboard-buyer'
  | 'dashboard-confectioner'
  | 'dashboard-admin'
  | 'dashboard-extra'
  | null

/** Статус внедрения кабинета роли в текущем репозитории. */
export type RoleStatus = 'implemented' | 'hub' | 'planned' | 'service'

export interface RoleDefinition {
  id: AppRole
  label: string
  group: RoleGroup
  description: string
  dashboard: DashboardView
  status: RoleStatus
}

export const ROLE_REGISTRY: Record<AppRole, RoleDefinition> = {
  BUYER: {
    id: 'BUYER',
    label: 'Покупатель',
    group: 'base',
    description: 'Заказывает десерты: каталог, конструктор торта, индивидуальные заявки, избранное, уведомления.',
    dashboard: 'dashboard-buyer',
    status: 'implemented',
  },
  CONFECTIONER: {
    id: 'CONFECTIONER',
    label: 'Кондитер',
    group: 'base',
    description: 'Кабинет мастера: каталог изделий, заказы, заявки, эскроу-финансы и выплаты, профиль и верификация.',
    dashboard: 'dashboard-confectioner',
    status: 'implemented',
  },
  SUPPLIER: {
    id: 'SUPPLIER',
    label: 'Поставщик',
    group: 'base',
    description: 'B2B-поставки ингредиентов и декора для кондитеров: оптовый каталог, склад, закупки.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  COURIER: {
    id: 'COURIER',
    label: 'Курьер',
    group: 'base',
    description: 'Доставка заказов: активные доставки, история, заработок (финансовый раздел — предварительно).',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  ADMIN: {
    id: 'ADMIN',
    label: 'Администратор',
    group: 'base',
    description: 'Управление платформой: пользователи и роли, верификация кондитеров, споры, финансовый ledger.',
    dashboard: 'dashboard-admin',
    status: 'implemented',
  },
  SUPER_ADMIN: {
    id: 'SUPER_ADMIN',
    label: 'Супер-администратор',
    group: 'base',
    description: 'Расширение роли ADMIN: настройки платформы (SiteSetting) и управление администраторами.',
    dashboard: 'dashboard-admin',
    status: 'implemented',
  },
  MODERATOR: {
    id: 'MODERATOR',
    label: 'Модератор',
    group: 'moderation',
    description: 'Очереди модерации контента, жалобы, чёрный список, эскалации.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  SUPPORT: {
    id: 'SUPPORT',
    label: 'Поддержка',
    group: 'moderation',
    description: 'Тикеты пользователей, шаблоны ответов, эскалации в администрацию.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  GUEST: {
    id: 'GUEST',
    label: 'Гость',
    group: 'moderation',
    description: 'Неавторизованный посетитель: каталог и рецепты читает, действия — через окно входа.',
    dashboard: null,
    status: 'service',
  },
  BLOGGER: {
    id: 'BLOGGER',
    label: 'Блогер',
    group: 'extended',
    description: 'Промокоды с повышенным кэшбэком, обзоры кондитеров, реферальная программа.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  TASTER: {
    id: 'TASTER',
    label: 'Дегустатор',
    group: 'extended',
    description: 'Платные дегустации и сертифицированные отзывы о десертах.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  FRANCHISEE: {
    id: 'FRANCHISEE',
    label: 'Франчайзи',
    group: 'extended',
    description: 'Территория сети, роялти, кондитеры франшизы (финансовые графики — до решения владельца).',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  NUTRITIONIST: {
    id: 'NUTRITIONIST',
    label: 'Нутрициолог',
    group: 'extended',
    description: 'Верификация БЖУ изделий, справочник аллергенов, диетические подборки.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  CORPORATE_CLIENT: {
    id: 'CORPORATE_CLIENT',
    label: 'Корпоративный клиент',
    group: 'extended',
    description: 'Закупки десертов для компании: тендеры, счета и акты, сотрудники.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  COPYWRITER: {
    id: 'COPYWRITER',
    label: 'Копирайтер',
    group: 'extended',
    description: 'Тексты платформы: CMS-контент, рассылки, SEO-описания.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  FOOD_SERVICE: {
    id: 'FOOD_SERVICE',
    label: 'HoReCa / общепит',
    group: 'extended',
    description: 'Оптовые закупки у поставщиков, HoReCa-сертификаты.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  EVENT_ORGANIZER: {
    id: 'EVENT_ORGANIZER',
    label: 'Организатор мероприятий',
    group: 'extended',
    description: 'Тендеры на десерты для событий, подрядчики, пакеты услуг.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  PICKUP_POINT: {
    id: 'PICKUP_POINT',
    label: 'Пункт выдачи',
    group: 'extended',
    description: 'Выдача и хранение заказов (СВЕЖИЕ 24ч / ЗАМОРОЗКА 48ч), комиссия за хранение.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  WHOLESALER: {
    id: 'WHOLESALER',
    label: 'Оптовик',
    group: 'extended',
    description: 'Оптовые прайсы, контракты, регулярные поставки (RecurringOrder).',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  RECIPE_DEVELOPER: {
    id: 'RECIPE_DEVELOPER',
    label: 'Разработчик рецептов',
    group: 'extended',
    description: 'Автор рецептов маркетплейса: продажи, комиссия 20%, холд 72ч, отзывы.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  QUALITY_INSPECTOR: {
    id: 'QUALITY_INSPECTOR',
    label: 'Инспектор качества',
    group: 'niche',
    description: 'Выездные производственные проверки, сертификаты, нарушения.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  CERTIFICATION_AGENT: {
    id: 'CERTIFICATION_AGENT',
    label: 'Сертификационный агент',
    group: 'niche',
    description: 'Халяль/Кошер/Organic/HACCP/ISO 22000 — сертификация кондитеров.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  VENUE_OWNER: {
    id: 'VENUE_OWNER',
    label: 'Владелец площадки',
    group: 'niche',
    description: 'Площадки для праздников: услуги, прайсы, брони, комиссия площадки.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  ANIMATOR_AGENCY: {
    id: 'ANIMATOR_AGENCY',
    label: 'Агентство аниматоров',
    group: 'niche',
    description: 'Анимационные программы для праздников (логика на базе владельца площадки).',
    dashboard: 'dashboard-extra',
    status: 'planned',
  },
  RECREATION_CENTER: {
    id: 'RECREATION_CENTER',
    label: 'Развлекательный центр',
    group: 'niche',
    description: 'Залы боулинг/бильярд/детские зоны, плата за пронос торта (cakeFee).',
    dashboard: 'dashboard-extra',
    status: 'planned',
  },
  KIDS_CLUB: {
    id: 'KIDS_CLUB',
    label: 'Детский клуб',
    group: 'niche',
    description: 'Дни рождения по возрастным группам, кондитеры-партнёры.',
    dashboard: 'dashboard-extra',
    status: 'planned',
  },
  INSPECTOR: {
    id: 'INSPECTOR',
    label: 'Финансовый инспектор',
    group: 'niche',
    description: 'Финансовый аудит: ledger, аудит выплат, налоговые отчёты, fraud-логи.',
    dashboard: 'dashboard-extra',
    status: 'hub',
  },
  LOYALTY_PARTNER: {
    id: 'LOYALTY_PARTNER',
    label: 'Партнёр лояльности',
    group: 'niche',
    description: 'Внешний бизнес (кофейни, флористика), начисляющий и принимающий баллы Conditera.',
    dashboard: 'dashboard-extra',
    status: 'planned',
  },
  STUDIO: {
    id: 'STUDIO',
    label: 'Студия',
    group: 'niche',
    description: 'Кондитерская студия: рендерится в кабинете кондитера, масштаб задаёт businessScale/TeamMember.',
    dashboard: 'dashboard-confectioner',
    status: 'implemented',
  },
  AI_ASSISTANT: {
    id: 'AI_ASSISTANT',
    label: 'AI-ассистент',
    group: 'service',
    description: 'Сервисный актор: авто-модерация, генерация описаний. Не имеет UI-кабинета.',
    dashboard: null,
    status: 'service',
  },
}

export const ROLE_GROUP_LABELS: Record<RoleGroup, string> = {
  base: 'Базовые',
  moderation: 'Модерация',
  extended: 'Расширенные',
  niche: 'Нишевые',
  service: 'Сервисные',
}

export const ROLE_STATUS_LABELS: Record<RoleStatus, string> = {
  implemented: 'В КОДЕ',
  hub: 'ХАБ',
  planned: 'ПЛАН',
  service: 'СЕРВИС',
}

/** Приоритет ролей: первая по списку — primary (выше = приоритетнее). */
export const ROLE_PRIORITY: AppRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'MODERATOR',
  'SUPPORT',
  'INSPECTOR',
  'QUALITY_INSPECTOR',
  'CONFECTIONER',
  'RECIPE_DEVELOPER',
  'VENUE_OWNER',
  'STUDIO',
  'EVENT_ORGANIZER',
  'SUPPLIER',
  'COURIER',
  'PICKUP_POINT',
  'FRANCHISEE',
  'LOYALTY_PARTNER',
  'CORPORATE_CLIENT',
  'WHOLESALER',
  'FOOD_SERVICE',
  'ANIMATOR_AGENCY',
  'RECREATION_CENTER',
  'KIDS_CLUB',
  'NUTRITIONIST',
  'CERTIFICATION_AGENT',
  'TASTER',
  'BLOGGER',
  'COPYWRITER',
  'BUYER',
  'GUEST',
  'AI_ASSISTANT',
]

/**
 * Первичная роль из набора: определяет кабинет и дефолтный контекст.
 * Сейчас User.role — одна строка; функция готовит почву под мульти-роли.
 */
export function pickPrimaryRole(roles: readonly (AppRole | string)[]): AppRole | null {
  const known = roles.filter((r): r is AppRole => isKnownRole(r))
  if (known.length === 0) return null
  return ROLE_PRIORITY.find((p) => known.includes(p)) ?? null
}

/** Кабинет по роли (с fallback: неизвестная роль → хаб, гость → null). */
export function dashboardViewByRole(role: string | null | undefined): DashboardView {
  if (!role) return null
  if (isKnownRole(role)) return ROLE_REGISTRY[role].dashboard
  return role === 'ADMIN' ? 'dashboard-admin' : 'dashboard-extra'
}

/**
 * Куда вести пользователя после входа/регистрации — по первичной роли.
 * Кондитеры попадают в свой cabinet, остальные кабинеты — во view dashboard,
 * гости/сервисные роли — на главную.
 */
export function postAuthDestination(role: string): 'cabinet' | 'dashboard' | 'home' {
  switch (dashboardViewByRole(role)) {
    case 'dashboard-confectioner':
      return 'cabinet'
    case 'dashboard-admin':
    case 'dashboard-buyer':
    case 'dashboard-extra':
      return 'dashboard'
    default:
      return 'home'
  }
}

/** Человекочитаемая метка роли (устойчива к неизвестным значениям из БД). */
export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'Гость'
  if (isKnownRole(role)) return ROLE_REGISTRY[role].label
  return role
}

export function isKnownRole(value: string): value is AppRole {
  return (ROLES as readonly string[]).includes(value)
}

/** Роли, которые админ может назначить пользователю (без сервисных). */
export const ASSIGNABLE_ROLES: AppRole[] = ROLES.filter(
  (r) => ROLE_REGISTRY[r].status !== 'service',
)
