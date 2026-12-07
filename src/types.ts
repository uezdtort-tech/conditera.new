// Общие типы для клиентского кода (соответствуют ответам API)

import type { AppRole } from '@/lib/roles'

export interface AuthUser {
  id: string
  email: string
  name: string
  phone?: string | null
  city?: string | null
  role: AppRole
  profile?: ConfectionerProfile | null
}

export interface ConfectionerProfile {
  id: string
  userId: string
  displayName: string
  city: string
  about?: string | null
  activityType: string
  verified: boolean
  avatarUrl?: string | null
  minOrderKopecks: number
  deliveryRadiusKm: number
  ratingAvg: number
  ratingCount: number
  ordersDone: number
  balanceKopecks: number
  escrowKopecks: number
}

export interface Category {
  id: string
  slug: string
  name: string
  emoji: string
  _count?: { products: number }
}

export interface MasterBrief {
  id: string
  name: string
  city?: string | null
  profile?: {
    displayName: string
    city: string
    verified: boolean
    ratingAvg: number
    ratingCount: number
    ordersDone: number
    about?: string | null
    avatarUrl?: string | null
    deliveryRadiusKm?: number
    minOrderKopecks?: number
    // реквизиты прямого перевода (видит только покупатель с заказом этого кондитера)
    bankDetails?: string | null
    paymentInstruction?: string | null
  } | null
}

export interface MasterReview {
  id: string
  taste: number
  look: number
  accuracy: number
  communication: number
  timing: number
  deliveryScore: number
  comment: string
  createdAt: string
  buyer: { id: string; name: string }
  product?: { id: string; title: string } | null
}

export interface MasterProfile extends MasterBrief {
  createdAt?: string
  profile?: MasterBrief['profile'] & { activityType?: string }
}

export interface MasterPage {
  master: MasterProfile
  products: Product[]
  reviews: MasterReview[]
  criteriaAvg: Record<'taste' | 'look' | 'accuracy' | 'communication' | 'timing' | 'deliveryScore', number>
}

export interface Product {
  id: string
  confectionerId: string
  categoryId: string
  category?: Category
  title: string
  description: string
  composition?: string | null
  allergens?: string | null
  priceKopecks: number
  priceMaxKopecks?: number | null
  weightG?: number | null
  servings?: number | null
  leadTimeDays: number
  storage?: string | null
  imageUrl?: string | null
  imagesJson?: string | null
  city: string
  isActive: boolean
  ratingAvg: number
  ratingCount: number
  ordersCount: number
  createdAt?: string | null
  confectioner?: MasterBrief & { profile?: MasterBrief['profile'] }
  reviews?: Review[]
}

export interface CartItem {
  id: string
  productId: string
  qty: number
  product: Product
}

export interface OrderItem {
  id: string
  productId?: string | null
  titleSnapshot: string
  qty: number
  priceKopecks: number
  isCustom: boolean
}

export interface OrderEvent {
  id: string
  status: string
  actorRole: string
  message: string
  createdAt: string
}

export interface ProductionStage {
  id: string
  name: string
  seq: number
  status: string
  doneAt?: string | null
}

export interface Order {
  id: string
  number: string
  buyerId: string
  confectionerId: string
  status: string
  itemsTotalKopecks: number
  deliveryFeeKopecks: number
  serviceFeeKopecks: number
  totalKopecks: number
  commissionKopecks: number
  masterPayoutKopecks: number
  deliveryType: 'DELIVERY' | 'PICKUP'
  address?: string | null
  deliveryDate?: string | null
  deliverySlot?: string | null
  contactName?: string | null
  contactPhone?: string | null
  comment?: string | null
  handoverCode?: string | null
  requestId?: string | null
  // платёжная волна: способ и статус оплаты
  paymentMethod?: 'PLATFORM' | 'DIRECT_BANK' | 'DIRECT_CASH'
  paymentStatus?: 'UNPAID' | 'PAID' | 'REFUNDED'
  createdAt: string
  items: OrderItem[]
  events?: OrderEvent[]
  stages?: ProductionStage[]
  review?: { id: string } | null
  buyer?: { id: string; name: string; phone?: string | null }
  confectioner?: MasterBrief
}

export interface RequestOffer {
  id: string
  requestId: string
  confectionerId: string
  confectioner?: MasterBrief
  priceKopecks: number
  message: string
  terms?: string | null
  validUntil?: string | null
  status: 'INVITED' | 'SENT' | 'ACCEPTED' | 'DECLINED'
  createdAt: string
}

export interface CakeRequest {
  id: string
  buyerId: string
  title: string
  productType: string
  occasion?: string | null
  eventDate?: string | null
  guests?: number | null
  tiers?: number | null
  shape?: string | null
  baseFlavor?: string | null
  filling?: string | null
  coating?: string | null
  palette?: string | null
  inscription?: string | null
  decorationsJson?: string | null
  allergies?: string | null
  budgetMinKopecks?: number | null
  budgetMaxKopecks?: number | null
  /** Оценка конструктора — рассчитана сервером по каталогу (не доверяется клиенту) */
  estimateKopecks?: number | null
  /** Количество изделий для PIECES-типов (капкейки, наборы, шоколад…) */
  quantity?: number | null
  city: string
  address?: string | null
  deliveryType: 'DELIVERY' | 'PICKUP'
  referencesJson?: string | null
  comment?: string | null
  status: 'DRAFT' | 'SENT' | 'OFFER_ACCEPTED' | 'CLOSED'
  createdAt: string
  buyer?: { id: string; name: string; city?: string | null; phone?: string | null }
  offers?: RequestOffer[]
  messages?: ChatMessage[]
}

export interface ChatMessage {
  id: string
  senderId: string | null // null у системных сообщений ИИ-помощника (isSystem)
  text: string
  isSystem: boolean
  mediaUrl?: string | null
  readAt?: string | null
  createdAt: string
  sender?: { id: string; name: string; role: string }
}

// Карточка публикации в соцсети (конвейер: карточка → согласование админа → публикация)
export interface SocialPostInfo {
  id: string
  authorId: string
  author?: { id: string; name: string }
  targetType: 'PRODUCT' | 'NEWS' | 'CUSTOM'
  targetId?: string | null
  caption: string
  mediaUrl?: string | null
  channels: string[] // ['VK', 'TELEGRAM']
  status: 'DRAFT' | 'ON_REVIEW' | 'APPROVED' | 'REJECTED' | 'SCHEDULED' | 'PUBLISHED'
  scheduledAt?: string | null
  reviewedAt?: string | null
  reviewComment?: string | null
  publishedAt?: string | null
  externalUrls?: Record<string, string>
  createdAt: string
}

export interface Review {
  id: string
  orderId?: string
  taste: number
  look: number
  accuracy: number
  communication: number
  timing: number
  deliveryScore: number
  comment: string
  createdAt: string
  buyer?: { name: string }
}

export interface Notification {
  id: string
  title: string
  text: string
  link?: string | null
  read: boolean
  createdAt: string
}
