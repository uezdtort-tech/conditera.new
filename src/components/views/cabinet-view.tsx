'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  api,
  ApiClientError,
  formatDate,
  formatDateTime,
  formatMoney,
  formatRating,
  statusLabels,
} from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type {
  CakeRequest,
  Category,
  ChatMessage,
  ConfectionerProfile,
  Order,
  Product,
  ProductionStage,
  RequestOffer,
} from '@/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { SocialPostsPanel } from '@/components/social-posts-panel'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { VerificationStatusBanner } from '@/components/dashboard/shared'
import { ProductImagePicker } from '@/components/product-image-picker'

const TABS: { id: string; label: string }[] = [
  { id: 'overview', label: 'Обзор' },
  { id: 'products', label: 'Каталог' },
  { id: 'orders', label: 'Заказы' },
  { id: 'requests', label: 'Заявки' },
  { id: 'social', label: 'Публикации' },
  { id: 'finance', label: 'Финансы' },
  { id: 'profile', label: 'Профиль' },
]

const IMAGE_OPTIONS = [
  '/products/cake_classic.png',
  '/products/cake_wedding.png',
  '/products/cake_kids.png',
  '/products/bento_cake.png',
  '/products/cupcakes.png',
  '/products/chocolate_set.png',
  '/products/candy_bar.png',
  '/products/ginger_cookies.png',
  // ракурсы/детали одного изделия для галереи (разрез, вид сбоку/сверху, упаковка, текстура, декор)
  '/products/gallery/cake_classic_cut.png',
  '/products/gallery/cake_classic_side.png',
  '/products/gallery/cake_classic_top.png',
  '/products/gallery/cake_classic_box.png',
  '/products/gallery/cake_classic_texture.png',
  '/products/gallery/cake_classic_decor.png',
]

const ACTIVITY_TYPES: { value: string; label: string }[] = [
  { value: 'INDIVIDUAL', label: 'Физлицо' },
  { value: 'SELF_EMPLOYED', label: 'Самозанятый' },
  { value: 'IP', label: 'ИП' },
  { value: 'STUDIO', label: 'Студия' },
]

interface StatsProfile {
  balanceKopecks: number
  escrowKopecks: number
  ratingAvg: number
  ratingCount: number
  ordersDone: number
}

interface PayoutInfo {
  id: string
  amountKopecks: number
  status: string
  destination?: string | null
  createdAt: string
  processedAt?: string | null
}

interface StatsData {
  profile: StatsProfile | null
  revenueKopecks: number
  commissionKopecks: number
  expectedPayoutKopecks: number
  orders: {
    id: string
    number: string
    status: string
    totalKopecks: number
    itemsTotalKopecks: number
    commissionKopecks: number
    masterPayoutKopecks: number
    createdAt: string
  }[]
}

function parseDecorations(json?: string | null): string[] {
  if (!json) return []
  try {
    const parsed: unknown = JSON.parse(json)
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) =>
          typeof item === 'string'
            ? item
            : typeof item === 'object' && item !== null && 'name' in item
              ? String((item as { name: unknown }).name)
              : ''
        )
        .filter(Boolean)
    }
    return []
  } catch {
    return []
  }
}

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

function MiniChat({
  currentUserId,
  chatParam,
  chatId,
  title,
  onOpenChange,
}: {
  currentUserId: string
  chatParam: 'orderId' | 'requestId'
  chatId: string
  title: string
  onOpenChange: (open: boolean) => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [assistantMode, setAssistantMode] = useState(false)
  const [asking, setAsking] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api<{ messages: ChatMessage[] }>(
        `/api/messages?${chatParam}=${chatId}`
      )
      setMessages(data.messages)
      // открытый чат считаем прочитанным (fire-and-forget)
      api('/api/messages', { method: 'PATCH', body: { [chatParam]: chatId } }).catch(() => {})
    } catch {
      toast.error('Не удалось загрузить сообщения')
    } finally {
      setLoading(false)
    }
  }, [chatParam, chatId])

  useEffect(() => {
    void load()
    setAssistantMode(false)
  }, [load])

  const send = async () => {
    const trimmed = text.trim()
    if (!trimmed) return
    if (assistantMode) {
      setAsking(true)
      try {
        await api('/api/assistant/ask', {
          method: 'POST',
          body: { question: trimmed, ...(chatParam === 'requestId' ? { requestId: chatId } : {}) },
        })
        setText('')
        setAssistantMode(false)
        await load()
      } catch (err) {
        toast.error(err instanceof ApiClientError ? err.message : 'Помощник не ответил, попробуйте ещё раз')
      } finally {
        setAsking(false)
      }
      return
    }
    setSending(true)
    try {
      await api('/api/messages', { method: 'POST', body: { [chatParam]: chatId, text: trimmed } })
      setText('')
      await load()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось отправить сообщение')
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-foreground">{title}</DialogTitle>
          <DialogDescription className="flex items-center justify-between gap-2">
            <span>Чат с покупателем</span>
            {chatParam === 'requestId' && (
              <button
                type="button"
                onClick={() => setAssistantMode((v) => !v)}
                className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                  assistantMode ? 'bg-primary text-white' : 'border border-border text-muted-foreground hover:text-foreground'
                }`}
                title="Ответы по правилам платформы из базы знаний"
              >
                🤖 {assistantMode ? 'Режим помощника' : 'Спросить помощника'}
              </button>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-80 min-h-40 flex-1 space-y-3 overflow-y-auto rounded-lg bg-muted/50 p-3">
          {loading ? (
            <>
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="ml-auto h-10 w-1/2" />
            </>
          ) : messages.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Сообщений пока нет</p>
          ) : (
            messages.map((m) => {
              const own = m.senderId === currentUserId
              if (m.isSystem) {
                return (
                  <p key={m.id} className="text-center text-xs italic text-muted-foreground whitespace-pre-line">
                    {m.text}
                  </p>
                )
              }
              return (
                <div key={m.id} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                      own
                        ? 'bg-primary text-white'
                        : 'bg-muted text-foreground'
                    }`}
                  >
                    {!own && m.sender && (
                      <p className="mb-0.5 text-xs font-semibold opacity-70">{m.sender.name}</p>
                    )}
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    {m.mediaUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.mediaUrl} alt="Вложение" className="mt-2 max-h-40 rounded-lg border border-border object-cover" />
                    )}
                    <p className={`mt-1 text-[10px] ${own ? 'text-white/70' : 'text-muted-foreground'}`}>
                      {formatDateTime(m.createdAt)}
                    </p>
                  </div>
                </div>
              )
            })
          )}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={assistantMode ? 'Спросите помощника о правилах платформы…' : 'Сообщение…'}
            className="flex-1"
          />
          <Button
            type="submit"
            disabled={sending || asking || !text.trim()}
            className="h-11 bg-primary hover:bg-primary-hover"
          >
            Отправить
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function OfferForm({ requestId, onDone }: { requestId: string; onDone: () => void }) {
  const [price, setPrice] = useState('')
  const [message, setMessage] = useState('')
  const [terms, setTerms] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!price || !message.trim()) {
      toast.error('Укажите цену и сообщение')
      return
    }
    setSending(true)
    try {
      await api(`/api/requests/${requestId}/offers`, {
        method: 'POST',
        body: { price: Number(price), message: message.trim(), terms: terms.trim() || undefined },
      })
      toast.success('Предложение отправлено покупателю')
      onDone()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось отправить предложение')
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg bg-primary-soft/60 p-3">
      <p className="text-sm font-semibold text-foreground">Предложить условия</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`offer-price-${requestId}`}>Цена, ₽</Label>
          <Input
            id={`offer-price-${requestId}`}
            type="number"
            min="0"
            required
            className="h-11"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="3500"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`offer-terms-${requestId}`}>Условия</Label>
          <Input
            id={`offer-terms-${requestId}`}
            className="h-11"
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="Срок, доставка…"
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`offer-msg-${requestId}`}>Сообщение</Label>
        <Textarea
          id={`offer-msg-${requestId}`}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Опишите, как выполните заказ…"
        />
      </div>
      <Button
        type="submit"
        disabled={sending}
        className="h-11 w-full bg-primary hover:bg-primary-hover"
      >
        {sending ? 'Отправляем…' : 'Отправить предложение'}
      </Button>
    </form>
  )
}

export function CabinetView({ initialTab }: { initialTab?: string }) {
  const { user, userLoaded, loadUser, navigate } = useApp()

  const [tab, setTab] = useState<string>(
    TABS.some((t) => t.id === initialTab) ? (initialTab as string) : 'overview'
  )

  const [stats, setStats] = useState<StatsData | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [requests, setRequests] = useState<CakeRequest[]>([])
  const [profile, setProfile] = useState<ConfectionerProfile | null>(null)

  const [loading, setLoading] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null)
  const [stagesMap, setStagesMap] = useState<Record<string, ProductionStage[]>>({})
  const [busyOrder, setBusyOrder] = useState<string | null>(null)

  const [chat, setChat] = useState<
    { kind: 'order' | 'request'; id: string; title: string } | null
  >(null)

  const [addOpen, setAddOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)
  const [cancelOrder, setCancelOrder] = useState<Order | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [handoverCodeDraft, setHandoverCodeDraft] = useState<Record<string, string>>({})
  const [busyProduct, setBusyProduct] = useState<string | null>(null)

  const [productForm, setProductForm] = useState({
    categoryId: '',
    title: '',
    description: '',
    composition: '',
    allergens: '',
    price: '',
    priceMax: '',
    weightG: '',
    servings: '',
    leadTimeDays: '1',
    storage: '',
    images: [] as string[],
    city: '',
    isActive: true,
  })

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    city: '',
    about: '',
    activityType: 'INDIVIDUAL',
    minOrderRubles: '',
    deliveryRadiusKm: '',
  })

  const isConfectioner = user?.role === 'CONFECTIONER'

  useEffect(() => {
    if (!userLoaded) void loadUser()
  }, [userLoaded, loadUser])

  const loadStats = useCallback(async () => {
    setLoading(true)
    try {
      setStats(await api<StatsData>('/api/confectioner/stats'))
    } catch {
      toast.error('Не удалось загрузить статистику')
    } finally {
      setLoading(false)
    }
  }, [])

  const [payouts, setPayouts] = useState<PayoutInfo[]>([])
  const [payoutOpen, setPayoutOpen] = useState(false)
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutDestination, setPayoutDestination] = useState('')
  const [payoutBusy, setPayoutBusy] = useState(false)

  const loadPayouts = useCallback(async () => {
    try {
      const data = await api<{ payouts: PayoutInfo[]; balanceKopecks: number; escrowKopecks: number }>(
        '/api/payouts'
      )
      setPayouts(data.payouts)
    } catch {
      // выплаты необязательны для отображения
    }
  }, [])

  const requestPayout = async () => {
    const rubles = Number(payoutAmount.replace(',', '.'))
    if (!Number.isFinite(rubles) || rubles <= 0) {
      toast.error('Укажите корректную сумму')
      return
    }
    setPayoutBusy(true)
    try {
      await api('/api/payouts', {
        method: 'POST',
        body: {
          amountKopecks: Math.round(rubles * 100),
          destination: payoutDestination.trim(),
          idempotencyKey: `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        },
      })
      toast.success('Запрос выплаты отправлен')
      setPayoutOpen(false)
      setPayoutAmount('')
      setPayoutDestination('')
      await Promise.all([loadPayouts(), loadStats()])
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось запросить выплату')
    } finally {
      setPayoutBusy(false)
    }
  }

  const cancelPayout = async (payoutId: string) => {
    try {
      await api('/api/payouts', { method: 'PATCH', body: { payoutId } })
      toast.success('Выплата отменена, средства возвращены в баланс')
      await Promise.all([loadPayouts(), loadStats()])
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось отменить выплату')
    }
  }

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ products: Product[] }>('/api/confectioner/products')
      setProducts(data.products)
    } catch {
      toast.error('Не удалось загрузить каталог')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCategories = useCallback(async () => {
    try {
      const data = await api<{ categories: Category[] }>('/api/catalog/categories')
      setCategories(data.categories)
    } catch {
      // категории необязательны для отображения
    }
  }, [])

  const loadOrders = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ orders: Order[] }>('/api/orders?role=master')
      setOrders(data.orders)
    } catch {
      toast.error('Не удалось загрузить заказы')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadRequests = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ requests: CakeRequest[] }>('/api/requests?role=master')
      setRequests(data.requests)
    } catch {
      toast.error('Не удалось загрузить заявки')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ profile: ConfectionerProfile | null }>(
        '/api/confectioner/profile'
      )
      const p = data.profile
      setProfile(p)
      if (p) {
        setProfileForm({
          displayName: p.displayName,
          city: p.city,
          about: p.about ?? '',
          activityType: ACTIVITY_TYPES.some((a) => a.value === p.activityType)
            ? p.activityType
            : 'INDIVIDUAL',
          minOrderRubles: p.minOrderKopecks ? String(p.minOrderKopecks / 100) : '',
          deliveryRadiusKm: p.deliveryRadiusKm ? String(p.deliveryRadiusKm) : '',
        })
      }
    } catch {
      toast.error('Не удалось загрузить профиль')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isConfectioner) return
    if (tab === 'overview' || tab === 'finance') void loadStats()
    if (tab === 'finance') void loadPayouts()
    if (tab === 'products') {
      void loadProducts()
      void loadCategories()
    }
    if (tab === 'orders') void loadOrders()
    if (tab === 'requests') void loadRequests()
    if (tab === 'profile') void loadProfile()
  }, [
    tab,
    isConfectioner,
    loadStats,
    loadProducts,
    loadCategories,
    loadOrders,
    loadRequests,
    loadProfile,
  ])

  // ---------- Действия с заказами ----------

  const orderAction = async (
    orderId: string,
    action: string,
    extra?: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusyOrder(orderId)
    try {
      await api(`/api/orders/${orderId}`, { method: 'PATCH', body: { action, ...extra } })
      toast.success(successMsg ?? 'Статус заказа обновлён')
      await loadOrders()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось выполнить действие')
    } finally {
      setBusyOrder(null)
    }
  }

  const toggleStages = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null)
      return
    }
    setExpandedOrderId(orderId)
    try {
      const data = await api<{ order: Order }>(`/api/orders/${orderId}`)
      setStagesMap((prev) => ({ ...prev, [orderId]: data.order.stages ?? [] }))
    } catch {
      toast.error('Не удалось загрузить этапы производства')
    }
  }

  const markStage = async (orderId: string, stageId: string) => {
    try {
      await api(`/api/orders/${orderId}/stages`, { method: 'POST', body: { stageId } })
      toast.success('Этап отмечен как выполненный')
      const data = await api<{ order: Order }>(`/api/orders/${orderId}`)
      setStagesMap((prev) => ({ ...prev, [orderId]: data.order.stages ?? [] }))
      await loadOrders()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось отметить этап')
    }
  }

  const submitCancel = async () => {
    if (!cancelOrder) return
    if (!cancelReason.trim()) {
      toast.error('Укажите причину отмены')
      return
    }
    await orderAction(cancelOrder.id, 'cancel', { reason: cancelReason.trim() }, 'Заказ отменён')
    setCancelOrder(null)
    setCancelReason('')
  }

  // ---------- Действия с каталогом ----------

  const toggleProduct = async (product: Product) => {
    setBusyProduct(product.id)
    try {
      await api('/api/confectioner/products', {
        method: 'PATCH',
        body: { id: product.id, isActive: !product.isActive },
      })
      toast.success(product.isActive ? 'Изделие скрыто' : 'Изделие снова в продаже')
      await loadProducts()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось обновить изделие')
    } finally {
      setBusyProduct(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setBusyProduct(deleteTarget.id)
    try {
      const res = await api<{ deleted?: boolean; archived?: boolean }>(
        `/api/confectioner/products?id=${deleteTarget.id}`,
        { method: 'DELETE' }
      )
      if (res.archived) {
        toast.info('Изделие скрыто из каталога (были заказы)')
      } else {
        toast.success('Изделие удалено')
      }
      setDeleteTarget(null)
      await loadProducts()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось удалить изделие')
    } finally {
      setBusyProduct(null)
    }
  }

  const createProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productForm.categoryId || !productForm.title || !productForm.price || !productForm.city) {
      toast.error('Заполните обязательные поля: категория, название, цена, город')
      return
    }
    try {
      await api('/api/confectioner/products', {
        method: 'POST',
        body: {
          categoryId: productForm.categoryId,
          title: productForm.title,
          description: productForm.description,
          composition: productForm.composition || undefined,
          allergens: productForm.allergens || undefined,
          price: Number(productForm.price),
          priceMax: productForm.priceMax ? Number(productForm.priceMax) : undefined,
          weightG: productForm.weightG ? Number(productForm.weightG) : undefined,
          servings: productForm.servings ? Number(productForm.servings) : undefined,
          leadTimeDays: Number(productForm.leadTimeDays) || 1,
          storage: productForm.storage || undefined,
          images: productForm.images.length ? productForm.images : undefined,
          city: productForm.city,
          isActive: productForm.isActive,
        },
      })
      toast.success('Изделие добавлено в каталог')
      setAddOpen(false)
      setProductForm({
        categoryId: '',
        title: '',
        description: '',
        composition: '',
        allergens: '',
        price: '',
        priceMax: '',
        weightG: '',
        servings: '',
        leadTimeDays: '1',
        storage: '',
        images: [],
        city: user?.city ?? profile?.city ?? '',
        isActive: true,
      })
      await loadProducts()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось создать изделие')
    }
  }

  // ---------- Профиль ----------

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      await api('/api/confectioner/profile', {
        method: 'PUT',
        body: {
          displayName: profileForm.displayName,
          city: profileForm.city,
          about: profileForm.about || undefined,
          activityType: profileForm.activityType,
          minOrderKopecks: Math.round(Number(profileForm.minOrderRubles || 0) * 100),
          deliveryRadiusKm: Number(profileForm.deliveryRadiusKm) || 0,
        },
      })
      toast.success('Профиль сохранён')
      await loadProfile()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось сохранить профиль')
    } finally {
      setSavingProfile(false)
    }
  }

  // ---------- Платёжные настройки кондитера (платёжная волна) ----------

  const [paySettings, setPaySettings] = useState<{
    settings?: {
      bankDetails?: string | null
      paymentInstruction?: string | null
      acceptPlatform: boolean
      acceptDirectBank: boolean
      acceptDirectCash: boolean
    }
    platform?: { platformPaymentsEnabled: boolean; directBankEnabled: boolean; directCashEnabled: boolean; paymentsMode?: string }
    methods?: { available: Record<string, boolean>; reasons: Record<string, string>; labels: Record<string, string> }
  } | null>(null)
  const [payForm, setPayForm] = useState({ bankDetails: '', paymentInstruction: '', acceptPlatform: true, acceptDirectBank: true, acceptDirectCash: false })
  const [savingPay, setSavingPay] = useState(false)

  const loadPaySettings = useCallback(async () => {
    try {
      const j = await api<{
        settings?: {
          bankDetails?: string | null
          paymentInstruction?: string | null
          acceptPlatform: boolean
          acceptDirectBank: boolean
          acceptDirectCash: boolean
        }
        platform?: { platformPaymentsEnabled: boolean; directBankEnabled: boolean; directCashEnabled: boolean; paymentsMode?: string }
        methods?: { available: Record<string, boolean>; reasons: Record<string, string>; labels: Record<string, string> }
      }>('/api/confectioner/payment-settings')
      setPaySettings(j)
      if (j.settings) {
        setPayForm({
          bankDetails: j.settings.bankDetails ?? '',
          paymentInstruction: j.settings.paymentInstruction ?? '',
          acceptPlatform: j.settings.acceptPlatform,
          acceptDirectBank: j.settings.acceptDirectBank,
          acceptDirectCash: j.settings.acceptDirectCash,
        })
      }
    } catch {
      // тихо
    }
  }, [])

  useEffect(() => {
    if (isConfectioner && tab === 'profile') void loadPaySettings()
  }, [isConfectioner, tab, loadPaySettings])

  const savePaySettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingPay(true)
    try {
      await api('/api/confectioner/payment-settings', {
        method: 'PUT',
        body: {
          bankDetails: payForm.bankDetails.trim() || undefined,
          paymentInstruction: payForm.paymentInstruction.trim() || undefined,
          acceptPlatform: payForm.acceptPlatform,
          acceptDirectBank: payForm.acceptDirectBank,
          acceptDirectCash: payForm.acceptDirectCash,
        },
      })
      toast.success('Платёжные настройки сохранены')
      await loadPaySettings()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось сохранить настройки')
    } finally {
      setSavingPay(false)
    }
  }

  // ---------- Гuards ----------

  if (!userLoaded) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (user === null) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Войдите как кондитер</CardTitle>
            <CardDescription>
              Кабинет кондитера доступен только после входа в аккаунт с ролью «Кондитер».
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="h-11 w-full bg-primary hover:bg-primary-hover"
              onClick={() => navigate({ name: 'auth', mode: 'login' })}
            >
              Войти
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!isConfectioner) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">
              Доступ в кабинет открыт только кондитерам
            </CardTitle>
            <CardDescription>
              Ваш аккаунт имеет роль «Покупатель». Зарегистрируйтесь как кондитер, чтобы
              принимать заказы и управлять каталогом.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="h-11 w-full bg-primary hover:bg-primary-hover"
              onClick={() => navigate({ name: 'auth', mode: 'register' })}
            >
              Стать кондитером
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const statsProfile = stats?.profile ?? null

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="font-display mb-1 text-2xl font-bold text-foreground">Кабинет кондитера</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        {profile?.displayName ?? user.name}
        {profile?.verified && (
          <Badge className="ml-2 bg-success/10 text-success hover:bg-success/10">
            Проверен
          </Badge>
        )}
      </p>

      {/* Таб-навигация: горизонтальный скролл на mobile */}
      <div className="mb-5 overflow-x-auto pb-1">
        <div className="flex w-max gap-1 rounded-full bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                tab === t.id ? 'bg-primary text-white shadow' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- ОБЗОР ---------- */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {loading && !stats ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : (
            <>
              {/* В-9: баннер верификации во v2-кабинете (раньше был только в профиле) */}
              {statsProfile !== null && (
                <VerificationStatusBanner verified={profile?.verified ?? user?.profile?.verified ?? false} />
              )}

              {statsProfile === null && (
                <Card className="border-border bg-primary-soft/60">
                  <CardHeader>
                    <CardTitle className="text-lg text-foreground">Заполните профиль</CardTitle>
                    <CardDescription>
                      Чтобы покупатели находили вас в каталоге, заполните данные кондитерской:
                      название, город, радиус доставки и минимальный заказ.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      className="h-11 bg-primary hover:bg-primary-hover"
                      onClick={() => setTab('profile')}
                    >
                      Заполнить профиль
                    </Button>
                  </CardContent>
                </Card>
              )}

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <KpiCard
                  label="Доступно к выплате"
                  value={formatMoney(statsProfile?.balanceKopecks ?? 0)}
                />
                <KpiCard
                  label="На защищённом счёте"
                  value={formatMoney(statsProfile?.escrowKopecks ?? 0)}
                  hint="Эскроу до подтверждения передачи"
                />
                <KpiCard
                  label="Заказов выполнено"
                  value={String(statsProfile?.ordersDone ?? 0)}
                />
                <KpiCard
                  label="Рейтинг"
                  value={formatRating(statsProfile?.ratingAvg ?? 0)}
                  hint={`${statsProfile?.ratingCount ?? 0} оценок`}
                />
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base text-foreground">Последние заказы</CardTitle>
                </CardHeader>
                <CardContent className="max-h-96 space-y-2 overflow-y-auto">
                  {stats && stats.orders.length === 0 && (
                    <p className="py-4 text-center text-sm text-muted-foreground">Заказов пока нет</p>
                  )}
                  {(stats?.orders ?? []).slice(0, 5).map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{o.number}</p>
                        <p className="text-xs text-muted-foreground">
                          {statusLabels[o.status] ?? o.status} · {formatMoney(o.totalKopecks)}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        className="h-11 shrink-0 border-border text-foreground hover:text-primary"
                        onClick={() => navigate({ name: 'order', orderId: o.id })}
                      >
                        Открыть
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* ---------- КАТАЛОГ ---------- */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-foreground">Мои изделия</h2>
            <Button
              className="h-11 bg-primary hover:bg-primary-hover"
              onClick={() => {
                setProductForm((f) => ({ ...f, city: f.city || user.city || profile?.city || '' }))
                setAddOpen(true)
              }}
            >
              Добавить изделие
            </Button>
          </div>

          {loading && products.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                В каталоге пока нет изделий. Добавьте первое!
              </CardContent>
            </Card>
          ) : (
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {products.map((p) => (
                <Card key={p.id}>
                  <CardContent className="flex gap-3 p-3">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        className="h-24 w-24 shrink-0 rounded-lg bg-muted object-cover"
                      />
                    ) : (
                      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-muted text-3xl">
                        🍰
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{p.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {p.category ? `${p.category.emoji} ${p.category.name}` : '—'} ·{' '}
                            {p.city}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-primary">
                            {p.priceMaxKopecks
                              ? `${formatMoney(p.priceKopecks)} – ${formatMoney(p.priceMaxKopecks)}`
                              : formatMoney(p.priceKopecks)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            ★ {formatRating(p.ratingAvg)} · {p.ordersCount} заказов
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={p.isActive}
                            disabled={busyProduct === p.id}
                            onCheckedChange={() => void toggleProduct(p)}
                            aria-label="В продаже"
                          />
                          <span className="text-xs text-muted-foreground">В продаже</span>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyProduct === p.id}
                          className="h-9 border-border text-muted-foreground"
                          onClick={() => void toggleProduct(p)}
                        >
                          {p.isActive ? 'Скрыть' : 'Показать'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 border-border text-primary hover:bg-primary-soft"
                          onClick={() => setDeleteTarget(p)}
                        >
                          Удалить
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------- ЗАКАЗЫ ---------- */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-foreground">Заказы</h2>
          {loading && orders.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-40" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Заказов пока нет
              </CardContent>
            </Card>
          ) : (
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {orders.map((o) => (
                <Card key={o.id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base text-foreground">{o.number}</CardTitle>
                      <Badge className="bg-primary-soft text-primary hover:bg-primary-soft">
                        {statusLabels[o.status] ?? o.status}
                      </Badge>
                    </div>
                    <CardDescription>
                      Покупатель: {o.buyer?.name ?? '—'} · {formatDateTime(o.createdAt)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-1">
                      {o.items.map((item) => (
                        <p key={item.id} className="text-sm text-foreground">
                          {item.titleSnapshot} × {item.qty}
                          <span className="text-muted-foreground">
                            {' '}
                            — {formatMoney(item.priceKopecks * item.qty)}
                          </span>
                        </p>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <p className="text-muted-foreground">
                        Итого:{' '}
                        <span className="font-semibold text-foreground">
                          {formatMoney(o.totalKopecks)}
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        К выплате:{' '}
                        <span className="font-semibold text-primary">
                          {formatMoney(o.masterPayoutKopecks)}
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        {o.deliveryType === 'DELIVERY' ? 'Доставка' : 'Самовывоз'}
                        {o.address ? `: ${o.address}` : ''}
                      </p>
                      <p className="text-muted-foreground">Дата: {formatDate(o.deliveryDate)}</p>
                    </div>

                    {(o.status === 'READY' || o.status === 'HANDOVER_PENDING') && (
                      <div className="rounded-lg bg-warning/10 p-2 text-xs text-foreground">
                        Код подтверждения у покупателя:{' '}
                        <span className="font-mono font-bold">{o.handoverCode ?? '—'}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {o.status === 'AWAITING_PAYMENT' &&
                        (o.paymentMethod === 'DIRECT_BANK' || o.paymentMethod === 'DIRECT_CASH') &&
                        (o.paymentStatus ?? 'UNPAID') === 'UNPAID' && (
                          <Button
                            disabled={busyOrder === o.id}
                            className="h-11 bg-primary hover:bg-primary-hover"
                            onClick={() =>
                              void orderAction(
                                o.id,
                                'confirm_direct_payment',
                                undefined,
                                'Оплата подтверждена, покупатель уведомлён'
                              )
                            }
                          >
                            {busyOrder === o.id
                              ? 'Подтверждаем…'
                              : o.paymentMethod === 'DIRECT_BANK'
                                ? 'Подтвердить перевод'
                                : 'Подтвердить оплату наличными'}
                          </Button>
                        )}
                      {o.status === 'PAID' && (
                        <Button
                          disabled={busyOrder === o.id}
                          className="h-11 bg-primary hover:bg-primary-hover"
                          onClick={() => void orderAction(o.id, 'accept', undefined, 'Заказ принят в работу')}
                        >
                          Принять в работу
                        </Button>
                      )}
                      {o.status === 'ACCEPTED' && (
                        <Button
                          disabled={busyOrder === o.id}
                          className="h-11 bg-primary hover:bg-primary-hover"
                          onClick={() =>
                            void orderAction(o.id, 'start_production', undefined, 'Производство начато')
                          }
                        >
                          Начать производство
                        </Button>
                      )}
                      {o.status === 'IN_PRODUCTION' && (
                        <>
                          <Button
                            variant="outline"
                            className="h-11 border-border text-foreground"
                            onClick={() => void toggleStages(o.id)}
                          >
                            {expandedOrderId === o.id
                              ? 'Скрыть этапы'
                              : 'Этапы производства'}
                          </Button>
                          <Button
                            disabled={busyOrder === o.id}
                            className="h-11 bg-primary hover:bg-primary-hover"
                            onClick={() =>
                              void orderAction(
                                o.id,
                                'quality_check',
                                undefined,
                                'Заказ отправлен на проверку качества'
                              )
                            }
                          >
                            На проверку качества
                          </Button>
                        </>
                      )}
                      {o.status === 'QUALITY_CHECK' && (
                        <Button
                          disabled={busyOrder === o.id}
                          className="h-11 bg-primary hover:bg-primary-hover"
                          onClick={() =>
                            void orderAction(o.id, 'ready', undefined, 'Изделие готово к передаче')
                          }
                        >
                          Проверка пройдена — готов
                        </Button>
                      )}
                      {o.status === 'READY' && (
                        <Button
                          disabled={busyOrder === o.id}
                          variant="outline"
                          className="h-11 border-border text-foreground"
                          onClick={() =>
                            void orderAction(
                              o.id,
                              'schedule_handover',
                              undefined,
                              'Передача назначена'
                            )
                          }
                        >
                          Назначить передачу
                        </Button>
                      )}
                      {(o.status === 'READY' || o.status === 'HANDOVER_PENDING') && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="Код покупателя"
                            aria-label={`Код подтверждения передачи для заказа ${o.number}`}
                            value={handoverCodeDraft[o.id] ?? ''}
                            onChange={(e) =>
                              setHandoverCodeDraft((prev) => ({
                                ...prev,
                                [o.id]: e.target.value.replace(/\D/g, ''),
                              }))
                            }
                            className="h-11 w-36 rounded-md border border-input bg-card px-3 text-center font-mono text-base tracking-widest outline-none focus:border-ring"
                          />
                          <Button
                            disabled={busyOrder === o.id || (handoverCodeDraft[o.id] ?? '').length === 0}
                            className="h-11 bg-primary hover:bg-primary-hover"
                            onClick={() =>
                              void orderAction(
                                o.id,
                                'handover',
                                { code: (handoverCodeDraft[o.id] ?? '').trim() },
                                'Передача изделия подтверждена'
                              )
                            }
                          >
                            Подтвердить передачу изделия
                          </Button>
                        </div>
                      )}
                      {(o.status === 'PAID' || o.status === 'ACCEPTED') && (
                        <Button
                          variant="outline"
                          className="h-11 border-border text-primary hover:bg-primary-soft"
                          onClick={() => {
                            setCancelOrder(o)
                            setCancelReason('')
                          }}
                        >
                          Отменить
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        className="h-11 border-border text-foreground"
                        onClick={() =>
                          setChat({
                            kind: 'order',
                            id: o.id,
                            title: `Чат по заказу ${o.number}`,
                          })
                        }
                      >
                        Чат
                      </Button>
                      <Button
                        variant="outline"
                        className="h-11 border-border text-foreground"
                        onClick={() => navigate({ name: 'order', orderId: o.id })}
                      >
                        Открыть
                      </Button>
                    </div>

                    {expandedOrderId === o.id && o.status === 'IN_PRODUCTION' && (
                      <div className="space-y-2 rounded-lg bg-muted/50 p-3">
                        {(stagesMap[o.id] ?? []).length === 0 ? (
                          <Skeleton className="h-8 w-full" />
                        ) : (
                          (stagesMap[o.id] ?? [])
                            .slice()
                            .sort((a, b) => a.seq - b.seq)
                            .map((stage) => (
                              <div
                                key={stage.id}
                                className="flex items-center justify-between gap-2 text-sm"
                              >
                                <span className="flex items-center gap-2 text-foreground">
                                  <span
                                    className={
                                      stage.status === 'DONE'
                                        ? 'font-semibold text-success'
                                        : 'text-muted-foreground'
                                    }
                                  >
                                    {stage.status === 'DONE' ? '✓' : '○'}
                                  </span>
                                  {stage.name}
                                  {stage.status === 'DONE' && stage.doneAt && (
                                    <span className="text-xs text-muted-foreground">
                                      {formatDateTime(stage.doneAt)}
                                    </span>
                                  )}
                                </span>
                                {stage.status === 'PENDING' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-9 border-border text-primary hover:bg-primary-soft"
                                    onClick={() => void markStage(o.id, stage.id)}
                                  >
                                    Отметить
                                  </Button>
                                )}
                              </div>
                            ))
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------- ЗАЯВКИ ---------- */}
      {tab === 'requests' && (
        <div className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-foreground">Заявки на торт</h2>
          {loading && requests.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-40" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Заявок пока нет
              </CardContent>
            </Card>
          ) : (
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {requests.map((r) => {
                // актуальное предложение: SENT/ACCEPTED имеет приоритет над устаревшим INVITED/DECLINED
                const myOffers = r.offers
                  ?.filter((o) => o.confectionerId === user.id)
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                const myOffer: RequestOffer | undefined =
                  myOffers?.find((o) => o.status === 'SENT' || o.status === 'ACCEPTED') ??
                  myOffers?.[0]
                const decorations = parseDecorations(r.decorationsJson)
                return (
                  <Card key={r.id}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base text-foreground">{r.title}</CardTitle>
                      <CardDescription>
                        {r.productType}
                        {r.occasion ? ` · ${r.occasion}` : ''} · {r.city}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                        <span>Дата события: {formatDate(r.eventDate)}</span>
                        {r.guests != null && <span>Гостей: {r.guests}</span>}
                        <span>
                          Бюджет:{' '}
                          {r.budgetMinKopecks != null || r.budgetMaxKopecks != null
                            ? `${r.budgetMinKopecks != null ? formatMoney(r.budgetMinKopecks) : '—'} – ${
                                r.budgetMaxKopecks != null ? formatMoney(r.budgetMaxKopecks) : '—'
                              }`
                            : '—'}
                        </span>
                      </div>
                      {decorations.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {decorations.map((d, i) => (
                            <Badge
                              key={i}
                              variant="outline"
                              className="border-border text-muted-foreground"
                            >
                              {d}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {r.comment && (
                        <p className="rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">
                          {r.comment}
                        </p>
                      )}

                      <div className="border-t border-border pt-2">
                        <p className="mb-1 text-xs font-semibold text-muted-foreground">
                          Мои предложения
                        </p>
                        {myOffer && myOffer.status !== 'INVITED' ? (
                          <div className="rounded-lg bg-muted/50 p-2">
                            <p className="text-sm font-semibold text-primary">
                              {formatMoney(myOffer.priceKopecks)}
                              {myOffer.status === 'ACCEPTED' && (
                                <Badge className="ml-2 bg-success/10 text-success hover:bg-success/10">
                                  Покупатель выбрал вас
                                </Badge>
                              )}
                              {myOffer.status === 'SENT' && (
                                <Badge
                                  variant="outline"
                                  className="ml-2 border-border text-muted-foreground"
                                >
                                  Отправлено
                                </Badge>
                              )}
                            </p>
                            <p className="mt-1 text-sm text-muted-foreground">{myOffer.message}</p>
                            {myOffer.terms && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                Условия: {myOffer.terms}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {myOffer?.status === 'INVITED'
                              ? 'Вы приглашены — предложите условия'
                              : 'Предложений пока нет'}
                          </p>
                        )}
                      </div>

                      {myOffer?.status === 'INVITED' && (
                        <OfferForm requestId={r.id} onDone={() => void loadRequests()} />
                      )}

                      <Button
                        variant="outline"
                        className="h-11 w-full border-border text-foreground sm:w-auto"
                        onClick={() =>
                          setChat({ kind: 'request', id: r.id, title: `Чат по заявке «${r.title}»` })
                        }
                      >
                        Чат с покупателем
                      </Button>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------- ПУБЛИКАЦИИ В СОЦСЕТИ ---------- */}
      {tab === 'social' && <SocialPostsPanel />}

      {/* ---------- ФИНАНСЫ ---------- */}
      {tab === 'finance' && (
        <div className="space-y-4">
          {loading && !stats ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <KpiCard
                  label="Доступно к выплате"
                  value={formatMoney(statsProfile?.balanceKopecks ?? 0)}
                />
                <KpiCard
                  label="На защищённом счёте"
                  value={formatMoney(statsProfile?.escrowKopecks ?? 0)}
                />
                <KpiCard
                  label="Ожидаемая выплата"
                  value={formatMoney(stats?.expectedPayoutKopecks ?? 0)}
                />
                <KpiCard label="Выручка" value={formatMoney(stats?.revenueKopecks ?? 0)} />
                <KpiCard
                  label="Комиссия платформы"
                  value={formatMoney(stats?.commissionKopecks ?? 0)}
                />
              </div>

              {/* Выплаты */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base text-foreground">Выплаты</CardTitle>
                    <CardDescription>
                      Выплата не превышает доступный остаток. Реквизиты маскируются.
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    className="bg-primary hover:bg-primary-hover"
                    onClick={() => setPayoutOpen(true)}
                    disabled={(statsProfile?.balanceKopecks ?? 0) < 50000}
                  >
                    Запросить выплату
                  </Button>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Дата</TableHead>
                        <TableHead>Реквизиты</TableHead>
                        <TableHead>Статус</TableHead>
                        <TableHead className="text-right">Сумма</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payouts.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="text-muted-foreground">
                            {formatDateTime(p.createdAt)}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{p.destination ?? '—'}</TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                p.status === 'PAID'
                                  ? 'border-success/30 text-success'
                                  : p.status === 'REQUESTED'
                                    ? 'border-warning/40 text-warning'
                                    : p.status === 'CANCELLED' || p.status === 'FAILED'
                                      ? 'border-border text-muted-foreground'
                                      : 'border-border text-foreground'
                              }
                            >
                              {{
                                REQUESTED: 'Запрошена',
                                APPROVED: 'Одобрена',
                                PROCESSING: 'Исполняется',
                                PAID: 'Выплачена',
                                FAILED: 'Не удалась',
                                CANCELLED: 'Отменена',
                              }[p.status] ?? p.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold text-primary">
                            {formatMoney(p.amountKopecks)}
                          </TableCell>
                          <TableCell className="text-right">
                            {p.status === 'REQUESTED' && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 border-border text-muted-foreground hover:bg-muted"
                                onClick={() => void cancelPayout(p.id)}
                              >
                                Отменить
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                      {payouts.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                            Выплат ещё не было
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base text-foreground">Заказы</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Номер</TableHead>
                        <TableHead>Статус</TableHead>
                        <TableHead className="text-right">Товары</TableHead>
                        <TableHead className="text-right">Комиссия</TableHead>
                        <TableHead className="text-right">К выплате</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(stats?.orders ?? []).map((o) => (
                        <TableRow key={o.id}>
                          <TableCell className="font-medium text-foreground">{o.number}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {statusLabels[o.status] ?? o.status}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatMoney(o.itemsTotalKopecks)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {formatMoney(o.commissionKopecks)}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-primary">
                            {formatMoney(o.masterPayoutKopecks)}
                          </TableCell>
                        </TableRow>
                      ))}
                      {stats && stats.orders.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                            Заказов пока нет
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <p className="text-xs text-muted-foreground">
                Комиссия платформы удерживается при расчёте. Средства из эскроу поступают в баланс
                после подтверждения передачи покупателем.
              </p>
            </>
          )}
        </div>
      )}

      {/* Диалог запроса выплаты */}
      <Dialog open={payoutOpen} onOpenChange={setPayoutOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Запрос выплаты</DialogTitle>
            <DialogDescription>
              Доступно: {formatMoney(statsProfile?.balanceKopecks ?? 0)}. Минимальная сумма — 500 ₽.
              Реквизиты получателя хранятся в маскированном виде.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="payout-amount">Сумма, ₽</Label>
              <Input
                id="payout-amount"
                inputMode="decimal"
                placeholder="Например: 5000"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="payout-destination">Карта или счёт получателя</Label>
              <Input
                id="payout-destination"
                placeholder="Например: 2200 1234 5678 9010"
                value={payoutDestination}
                onChange={(e) => setPayoutDestination(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayoutOpen(false)} className="border-border text-foreground hover:bg-muted">
              Назад
            </Button>
            <Button
              disabled={payoutBusy || !payoutAmount.trim() || payoutDestination.trim().length < 4}
              onClick={() => void requestPayout()}
              className="bg-primary hover:bg-primary-hover"
            >
              Отправить запрос
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------- ПРОФИЛЬ ---------- */}
      {tab === 'profile' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base text-foreground">Данные кондитерской</CardTitle>
            <CardDescription>
              {profile?.verified ? (
                <Badge className="bg-success/10 text-success hover:bg-success/10">
                  Проверен
                </Badge>
              ) : (
                <Badge variant="outline" className="border-border text-muted-foreground">
                  На проверке
                </Badge>
              )}{' '}
              — статус верификации меняет только администрация платформы.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading && profile === null ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : (
              <form onSubmit={saveProfile} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="pf-name">Название</Label>
                    <Input
                      id="pf-name"
                      required
                      className="h-11"
                      value={profileForm.displayName}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, displayName: e.target.value })
                      }
                      placeholder="Кондитерская «Уездный»"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pf-city">Город</Label>
                    <Input
                      id="pf-city"
                      required
                      className="h-11"
                      value={profileForm.city}
                      onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                      placeholder="Москва"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pf-about">О себе</Label>
                  <Textarea
                    id="pf-about"
                    value={profileForm.about}
                    onChange={(e) => setProfileForm({ ...profileForm, about: e.target.value })}
                    placeholder="Расскажите о своей кондитерской…"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Форма деятельности</Label>
                    <Select
                      value={profileForm.activityType}
                      onValueChange={(v) => setProfileForm({ ...profileForm, activityType: v })}
                    >
                      <SelectTrigger className="h-11 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ACTIVITY_TYPES.map((a) => (
                          <SelectItem key={a.value} value={a.value}>
                            {a.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pf-min-order">Мин. заказ, ₽</Label>
                    <Input
                      id="pf-min-order"
                      type="number"
                      min="0"
                      className="h-11"
                      value={profileForm.minOrderRubles}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, minOrderRubles: e.target.value })
                      }
                      placeholder="2000"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pf-radius">Радиус доставки, км</Label>
                    <Input
                      id="pf-radius"
                      type="number"
                      min="0"
                      className="h-11"
                      value={profileForm.deliveryRadiusKm}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, deliveryRadiusKm: e.target.value })
                      }
                      placeholder="15"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={savingProfile}
                  className="h-11 w-full bg-primary hover:bg-primary-hover sm:w-auto"
                >
                  {savingProfile ? 'Сохраняем…' : 'Сохранить'}
                </Button>
              </form>
            )}

            {/* ---------- Платёжные настройки (платёжная волна) ---------- */}
            <form onSubmit={savePaySettings} className="mt-6 space-y-4 border-t border-border pt-6">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Платёжные настройки</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Реквизиты видит только покупатель с заказом этого кондитера. Способы,
                  отключённые администратором платформы, включить нельзя.
                </p>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pay-bank">Реквизиты для банковского перевода</Label>
                <Textarea
                  id="pay-bank"
                  value={payForm.bankDetails}
                  onChange={(e) => setPayForm({ ...payForm, bankDetails: e.target.value })}
                  placeholder="Получатель, банк, счёт/карта"
                  rows={3}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pay-instruction">Инструкция покупателю / назначение платежа</Label>
                <Input
                  id="pay-instruction"
                  value={payForm.paymentInstruction}
                  onChange={(e) => setPayForm({ ...payForm, paymentInstruction: e.target.value })}
                  placeholder="Оплата заказа, номер заказа"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ['acceptPlatform', 'Картой онлайн через Conditera', 'platformPaymentsEnabled'],
                    ['acceptDirectBank', 'Банковский перевод', 'directBankEnabled'],
                    ['acceptDirectCash', 'Наличные при передаче', 'directCashEnabled'],
                  ] as const
                ).map(([key, label, platformKey]) => {
                  const platformEnabled = paySettings?.platform?.[platformKey] ?? true
                  const reason = paySettings?.methods?.reasons?.[key.toUpperCase() as 'PLATFORM' | 'DIRECT_BANK' | 'DIRECT_CASH']
                  return (
                    <label
                      key={key}
                      className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
                        payForm[key] && platformEnabled ? 'border-primary bg-primary-soft/30' : 'border-border'
                      } ${platformEnabled ? '' : 'opacity-60'}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-primary"
                        checked={payForm[key]}
                        disabled={!platformEnabled}
                        onChange={(e) => setPayForm({ ...payForm, [key]: e.target.checked })}
                      />
                      <span className="text-foreground">
                        {label}
                        {!platformEnabled && (
                          <span className="block text-xs text-muted-foreground">
                            {reason ?? 'Способ отключён администратором платформы'}
                          </span>
                        )}
                      </span>
                    </label>
                  )
                })}
              </div>
              <Button
                type="submit"
                disabled={savingPay}
                className="h-11 w-full bg-primary hover:bg-primary-hover sm:w-auto"
              >
                {savingPay ? 'Сохраняем…' : 'Сохранить платёжные настройки'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ---------- Диалог добавления изделия ---------- */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-foreground">Новое изделие</DialogTitle>
            <DialogDescription>
              Заполните карточку — цена и город указываются вручную.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={createProduct} className="space-y-4">
            <div className="space-y-1">
              <Label>Категория</Label>
              <Select
                value={productForm.categoryId}
                onValueChange={(v) => setProductForm({ ...productForm, categoryId: v })}
              >
                <SelectTrigger className="h-11 w-full">
                  <SelectValue placeholder="Выберите категорию" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.emoji} {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="np-title">Название *</Label>
                <Input
                  id="np-title"
                  required
                  className="h-11"
                  value={productForm.title}
                  onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                  placeholder="Торт «Медовик»"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="np-city">Город *</Label>
                <Input
                  id="np-city"
                  required
                  className="h-11"
                  value={productForm.city}
                  onChange={(e) => setProductForm({ ...productForm, city: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="np-desc">Описание *</Label>
              <Textarea
                id="np-desc"
                required
                value={productForm.description}
                onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                placeholder="Короткое описание изделия…"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="np-composition">Состав</Label>
                <Input
                  id="np-composition"
                  className="h-11"
                  value={productForm.composition}
                  onChange={(e) => setProductForm({ ...productForm, composition: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="np-allergens">Аллергены</Label>
                <Input
                  id="np-allergens"
                  className="h-11"
                  value={productForm.allergens}
                  onChange={(e) => setProductForm({ ...productForm, allergens: e.target.value })}
                  placeholder="молоко, орехи…"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="np-price">Цена, ₽ *</Label>
                <Input
                  id="np-price"
                  type="number"
                  min="0"
                  required
                  className="h-11"
                  value={productForm.price}
                  onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="np-price-max">Цена макс., ₽</Label>
                <Input
                  id="np-price-max"
                  type="number"
                  min="0"
                  className="h-11"
                  value={productForm.priceMax}
                  onChange={(e) => setProductForm({ ...productForm, priceMax: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="np-weight">Вес, г</Label>
                <Input
                  id="np-weight"
                  type="number"
                  min="0"
                  className="h-11"
                  value={productForm.weightG}
                  onChange={(e) => setProductForm({ ...productForm, weightG: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="np-servings">Порций</Label>
                <Input
                  id="np-servings"
                  type="number"
                  min="0"
                  className="h-11"
                  value={productForm.servings}
                  onChange={(e) => setProductForm({ ...productForm, servings: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="np-lead">Срок изготовления, дней *</Label>
                <Input
                  id="np-lead"
                  type="number"
                  min="0"
                  required
                  className="h-11"
                  value={productForm.leadTimeDays}
                  onChange={(e) =>
                    setProductForm({ ...productForm, leadTimeDays: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="np-storage">Хранение</Label>
                <Input
                  id="np-storage"
                  className="h-11"
                  value={productForm.storage}
                  onChange={(e) => setProductForm({ ...productForm, storage: e.target.value })}
                  placeholder="3 суток при +2…+6 °C"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Фотографии изделия</Label>
              <ProductImagePicker
                value={productForm.images}
                onChange={(images) => setProductForm({ ...productForm, images })}
                library={IMAGE_OPTIONS}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={productForm.isActive}
                onChange={(e) => setProductForm({ ...productForm, isActive: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
              Сразу в продаже
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 border-border"
                onClick={() => setAddOpen(false)}
              >
                Отмена
              </Button>
              <Button type="submit" className="h-11 bg-primary hover:bg-primary-hover">
                Добавить
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ---------- Диалог удаления изделия ---------- */}
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Удалить изделие?</DialogTitle>
            <DialogDescription>
              «{deleteTarget?.title}» будет удалено из каталога. Если по нему были заказы, оно
              будет скрыто, но сохранится в истории.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 border-border"
              onClick={() => setDeleteTarget(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              disabled={busyProduct === deleteTarget?.id}
              className="h-11 bg-primary hover:bg-primary-hover"
              onClick={() => void confirmDelete()}
            >
              Удалить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------- Диалог отмены заказа ---------- */}
      <Dialog open={cancelOrder !== null} onOpenChange={(open) => !open && setCancelOrder(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              Отмена заказа {cancelOrder?.number}
            </DialogTitle>
            <DialogDescription>
              Укажите причину — она будет видна покупателю.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Причина отмены…"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 border-border"
              onClick={() => setCancelOrder(null)}
            >
              Не отменять
            </Button>
            <Button
              type="button"
              disabled={busyOrder === cancelOrder?.id}
              className="h-11 bg-primary hover:bg-primary-hover"
              onClick={() => void submitCancel()}
            >
              Отменить заказ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------- Чат ---------- */}
      {chat && (
        <MiniChat
          currentUserId={user.id}
          chatParam={chat.kind === 'order' ? 'orderId' : 'requestId'}
          chatId={chat.id}
          title={chat.title}
          onOpenChange={(open) => !open && setChat(null)}
        />
      )}
    </div>
  )
}
