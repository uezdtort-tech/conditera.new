'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ChatPanel } from '@/components/chat-panel'
import { api, ApiClientError, formatDate, formatDateTime, formatMoney, statusLabels } from '@/lib/api-client'
import type { Order } from '@/types'
import { Camera, FileWarning } from 'lucide-react'

const DISPUTABLE = ['IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER']

// платёжная волна: подписи способа и статуса оплаты
const PAYMENT_STATUS_LABELS: Record<string, string> = {
  UNPAID: 'Не оплачен',
  PAID: 'Оплачен',
  REFUNDED: 'Возвращено',
}
const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PLATFORM: 'через платформу',
  DIRECT_BANK: 'прямой перевод',
  DIRECT_CASH: 'наличные при передаче',
}

interface OrderMedia {
  id: string
  kind: string
  url: string
  caption?: string | null
  authorId: string
  author?: { id: string; name: string }
  createdAt: string
}

interface DisputeInfo {
  id: string
  subject: string
  description: string
  amountAtRiskKopecks: number
  status: string
  resolution?: string | null
  createdAt: string
  events?: { id: string; actorRole: string; message: string; createdAt: string }[]
}

const MEDIA_KIND_LABELS: Record<string, string> = {
  PROCESS: 'Производство',
  FINAL_PRODUCT: 'Готовое изделие',
  PACKAGING: 'Упаковка/передача',
  REFERENCE: 'Референс',
}

const REVIEW_FIELDS: { key: 'taste' | 'look' | 'accuracy' | 'communication' | 'timing' | 'deliveryScore'; label: string }[] = [
  { key: 'taste', label: 'Вкус' },
  { key: 'look', label: 'Внешний вид' },
  { key: 'accuracy', label: 'Соответствие проекту' },
  { key: 'communication', label: 'Коммуникация' },
  { key: 'timing', label: 'Сроки' },
  { key: 'deliveryScore', label: 'Доставка' },
]

export function OrderView({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [viewerRole, setViewerRole] = useState<string>('BUYER')
  const [loadFailed, setLoadFailed] = useState(false)
  const loading = order === null && !loadFailed
  const [busy, setBusy] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [disputeOpen, setDisputeOpen] = useState(false)
  const [disputeSubject, setDisputeSubject] = useState('')
  const [disputeDescription, setDisputeDescription] = useState('')
  const [dispute, setDispute] = useState<DisputeInfo | null>(null)
  const [media, setMedia] = useState<OrderMedia[]>([])
  const [uploading, setUploading] = useState(false)
  const [reason, setReason] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewScores, setReviewScores] = useState({ taste: 5, look: 5, accuracy: 5, communication: 5, timing: 5, deliveryScore: 5 })
  const [reviewComment, setReviewComment] = useState('')
  const [paying, setPaying] = useState(false)

  // платформенный маршрут А: создание платежа в YooKassa (sandbox в dev)
  const payViaPlatform = async () => {
    setPaying(true)
    try {
      const json = await api<{ sandbox?: boolean; confirmationUrl?: string; payment?: { confirmationUrl?: string } }>(
        '/api/payments',
        {
          method: 'POST',
          body: { orderId, idempotencyKey: crypto.randomUUID() },
        }
      )
      const url = json.confirmationUrl ?? json.payment?.confirmationUrl
      if (json.sandbox && url) {
        toast.info('SANDBOX: имитация оплаты (dev)')
        window.location.href = url
        return
      }
      if (url) window.location.href = url
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось создать платёж')
    } finally {
      setPaying(false)
    }
  }

  // маршрут Б: кондитер подтверждает получение денег напрямую
  const confirmDirectPayment = async () => {
    setBusy(true)
    try {
      const data = await api<{ order: Order }>(`/api/orders/${orderId}`, {
        method: 'PATCH',
        body: { action: 'confirm_direct_payment' },
      })
      setOrder(data.order)
      toast.success('Оплата подтверждена, покупатель уведомлён')
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось подтвердить оплату')
    } finally {
      setBusy(false)
    }
  }

  const load = useCallback(async () => {
    try {
      const data = await api<{ order: Order; viewerRole: string }>(`/api/orders/${orderId}`)
      setOrder(data.order)
      setViewerRole(data.viewerRole)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось загрузить заказ')
      setLoadFailed(true)
    }
  }, [orderId])

  useEffect(() => {
    load()
  }, [load])

  // фотофиксация и спор загружаются отдельно
  useEffect(() => {
    api<{ media: OrderMedia[] }>(`/api/orders/${orderId}/media`)
      .then((d) => setMedia(d.media))
      .catch(() => {})
    api<{ dispute: DisputeInfo | null }>(`/api/orders/${orderId}/dispute`)
      .then((d) => setDispute(d.dispute))
      .catch(() => {})
  }, [orderId, order?.status])

  // статус может измениться со стороны второй стороны сделки — обновляем периодически
  useEffect(() => {
    const timer = setInterval(() => {
      api<{ order: Order; viewerRole: string }>(`/api/orders/${orderId}`)
        .then((data) => {
          setOrder(data.order)
          setViewerRole(data.viewerRole)
        })
        .catch(() => {})
    }, 10000)
    return () => clearInterval(timer)
  }, [orderId])

  const doAction = async (action: string, withReason?: string) => {
    setBusy(true)
    try {
      const data = await api<{ order: Order }>(`/api/orders/${orderId}`, {
        method: 'PATCH',
        body: { action, reason: withReason },
      })
      setOrder(data.order)
      setCancelOpen(false)
      setDisputeOpen(false)
      setReason('')
      toast.success('Действие выполнено')
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось выполнить действие')
    } finally {
      setBusy(false)
    }
  }

  const submitDispute = async () => {
    setBusy(true)
    try {
      const d = await api<{ dispute: DisputeInfo }>(`/api/orders/${orderId}/dispute`, {
        method: 'POST',
        body: { subject: disputeSubject.trim(), description: disputeDescription.trim() },
      })
      setDispute(d.dispute)
      setDisputeOpen(false)
      setDisputeSubject('')
      setDisputeDescription('')
      toast.success('Спор открыт. Средства заблокированы до решения администратора.')
      await load()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось открыть спор')
    } finally {
      setBusy(false)
    }
  }

  const uploadMedia = async (file: File, kind: 'PROCESS' | 'FINAL_PRODUCT' | 'PACKAGING') => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Файл больше 5 МБ')
      return
    }
    setUploading(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(new Error('read error'))
        reader.readAsDataURL(file)
      })
      await api<{ media: OrderMedia }>(`/api/orders/${orderId}/media`, {
        method: 'POST',
        body: { kind, dataUrl },
      })
      toast.success('Фото загружено')
      const d = await api<{ media: OrderMedia[] }>(`/api/orders/${orderId}/media`)
      setMedia(d.media)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось загрузить фото')
    } finally {
      setUploading(false)
    }
  }

  const submitReview = async () => {
    setBusy(true)
    try {
      await api<{ review: unknown }>(`/api/orders/${orderId}/review`, {
        method: 'POST',
        body: { ...reviewScores, comment: reviewComment },
      })
      toast.success('Спасибо за отзыв!')
      setReviewOpen(false)
      await load()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось отправить отзыв')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-muted-foreground">Заказ не найден</div>
    )
  }

  const status = order.status
  const isBuyer = viewerRole === 'BUYER'

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-bold text-foreground">Заказ {order.number}</h1>
        <Badge className="border-transparent bg-warning/10 text-foreground">
          {statusLabels[status] ?? status}
        </Badge>
        {order.paymentStatus && (
          <Badge variant="outline" className="border-border text-foreground">
            {PAYMENT_STATUS_LABELS[order.paymentStatus] ?? order.paymentStatus}
            {order.paymentMethod && ` · ${PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}`}
          </Badge>
        )}
      </div>
      {order.confectioner?.profile?.displayName && (
        <p className="text-sm text-muted-foreground">Кондитер: {order.confectioner.profile.displayName}</p>
      )}

      {/* Действия покупателя */}
      {isBuyer && (
        <div className="flex flex-wrap gap-2">
          {status === 'AWAITING_PAYMENT' && order.paymentMethod === 'PLATFORM' && order.paymentStatus === 'UNPAID' && (
            <>
              <Button disabled={busy || paying} onClick={payViaPlatform} className="bg-primary hover:bg-primary-hover">
                {paying ? 'Создаём платёж…' : 'Оплатить через Conditera'}
              </Button>
              <Button disabled={busy} variant="outline" onClick={() => setCancelOpen(true)} className="border-border text-foreground hover:bg-muted">
                Отменить
              </Button>
            </>
          )}
          {status === 'AWAITING_PAYMENT' && order.paymentMethod !== 'PLATFORM' && (
            <Button disabled={busy} variant="outline" onClick={() => setCancelOpen(true)} className="border-border text-foreground hover:bg-muted">
              Отменить
            </Button>
          )}
          {(status === 'PAID' || status === 'ACCEPTED') && (
            <Button disabled={busy} variant="outline" onClick={() => setCancelOpen(true)} className="border-border text-foreground hover:bg-muted">
              Отменить заказ
            </Button>
          )}
          {status === 'HANDED_OVER' && (
            <Button disabled={busy} onClick={() => doAction('confirm_completion')} className="h-12 w-full text-base bg-primary hover:bg-primary-hover">
              Подтвердить получение и завершить
            </Button>
          )}
          {DISPUTABLE.includes(status) && (
            <Button disabled={busy} variant="outline" onClick={() => setDisputeOpen(true)} className="border-border text-primary hover:bg-primary-soft">
              Открыть спор
            </Button>
          )}
          {status === 'COMPLETED' && !order.review && (
            <Button disabled={busy} onClick={() => setReviewOpen(true)} className="bg-primary hover:bg-primary-hover">
              Оставить отзыв
            </Button>
          )}
          {status === 'COMPLETED' && order.review && (
            <Badge className="border-transparent bg-success/10 text-success">Отзыв оставлен</Badge>
          )}
        </div>
      )}

      {/* Маршрут Б: реквизиты прямого перевода / наличные */}
      {isBuyer && status === 'AWAITING_PAYMENT' && order.paymentMethod === 'DIRECT_BANK' && order.paymentStatus === 'UNPAID' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">Оплата банковским переводом кондитеру</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Реквизиты получателя</p>
              <p className="whitespace-pre-line font-medium text-foreground">{order.confectioner?.profile?.bankDetails ?? 'Реквизиты не указаны — свяжитесь с кондитером в чате заказа'}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Назначение платежа</p>
              <p className="font-medium text-foreground">Оплата заказа {order.number}</p>
            </div>
            {order.confectioner?.profile?.paymentInstruction && (
              <div>
                <p className="text-xs text-muted-foreground">Инструкция кондитера</p>
                <p className="whitespace-pre-line text-foreground">{order.confectioner.profile.paymentInstruction}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">Сумма к переводу</p>
              <p className="font-mono text-lg font-bold text-primary">{formatMoney(order.totalKopecks)}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Деньги переводятся напрямую кондитеру, минуя платформу. После поступления кондитер подтвердит получение — заказ пойдёт в работу.
            </p>
          </CardContent>
        </Card>
      )}
      {isBuyer && status === 'AWAITING_PAYMENT' && order.paymentMethod === 'DIRECT_CASH' && order.paymentStatus === 'UNPAID' && (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Оплата наличными при передаче. Кондитер подтвердит получение при выдаче заказа.
        </p>
      )}

      {/* Действия кондитера для прямых заказов */}
      {!isBuyer && status === 'AWAITING_PAYMENT' && (order.paymentMethod === 'DIRECT_BANK' || order.paymentMethod === 'DIRECT_CASH') && order.paymentStatus === 'UNPAID' && (
        <Button disabled={busy} onClick={confirmDirectPayment} className="bg-primary hover:bg-primary-hover">
          {busy ? 'Подтверждаем…' : order.paymentMethod === 'DIRECT_BANK' ? 'Подтвердить перевод' : 'Подтвердить оплату наличными'}
        </Button>
      )}

      {/* Состав и суммы */}
      <Card>
        <CardHeader>
          <CardTitle className="text-foreground">Состав заказа</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-foreground">
                  {item.titleSnapshot} <span className="text-muted-foreground">× {item.qty}</span>
                </span>
                <span className="font-medium text-foreground">{formatMoney(item.priceKopecks * item.qty)}</span>
              </div>
            ))}
          </div>
          <Separator />
          <div className="space-y-1.5 text-sm text-muted-foreground">
            <div className="flex justify-between">
              <span>Изделия</span>
              <span>{formatMoney(order.itemsTotalKopecks)}</span>
            </div>
            <div className="flex justify-between">
              <span>Доставка</span>
              <span>{formatMoney(order.deliveryFeeKopecks)}</span>
            </div>
            <div className="flex justify-between">
              <span>Сервисный сбор</span>
              <span>{formatMoney(order.serviceFeeKopecks)}</span>
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between text-base font-bold text-primary">
              <span>ИТОГО</span>
              <span>{formatMoney(order.totalKopecks)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Детали доставки */}
      <Card>
        <CardHeader>
          <CardTitle className="text-foreground">Детали</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm text-foreground sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Способ получения: </span>
            {order.deliveryType === 'DELIVERY' ? 'Доставка' : 'Самовывоз'}
          </p>
          {order.address && (
            <p>
              <span className="text-muted-foreground">Адрес: </span>
              {order.address}
            </p>
          )}
          <p>
            <span className="text-muted-foreground">Дата: </span>
            {formatDate(order.deliveryDate)}
          </p>
          {order.deliverySlot && (
            <p>
              <span className="text-muted-foreground">Интервал: </span>
              {order.deliverySlot}
            </p>
          )}
          {order.contactName && (
            <p>
              <span className="text-muted-foreground">Контакт: </span>
              {order.contactName}
            </p>
          )}
          {order.contactPhone && (
            <p>
              <span className="text-muted-foreground">Телефон: </span>
              {order.contactPhone}
            </p>
          )}
          {order.comment && (
            <p className="sm:col-span-2">
              <span className="text-muted-foreground">Комментарий: </span>
              {order.comment}
            </p>
          )}
          {isBuyer && order.handoverCode && status !== 'COMPLETED' && status !== 'CANCELLED' && (
            <div className="rounded-lg bg-muted/50 p-4 text-center sm:col-span-2">
              <p className="mb-1 text-xs text-muted-foreground">Код подтверждения передачи</p>
              <p className="text-2xl font-bold tracking-widest text-primary">{order.handoverCode}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Этапы производства */}
      {order.stages && order.stages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Этапы производства</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5">
              {[...order.stages]
                .sort((a, b) => a.seq - b.seq)
                .map((stage) => (
                  <li key={stage.id} className="flex items-center gap-3 text-sm">
                    {stage.status === 'DONE' ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-success/10 text-xs text-success">✓</span>
                    ) : (
                      <span className="h-5 w-5 rounded-full border-2 border-border" />
                    )}
                    <span className={stage.status === 'DONE' ? 'text-foreground' : 'text-muted-foreground'}>
                      {stage.name}
                      {stage.status === 'DONE' && stage.doneAt && (
                        <span className="ml-2 text-xs text-muted-foreground">{formatDateTime(stage.doneAt)}</span>
                      )}
                    </span>
                  </li>
                ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Журнал событий */}
      {order.events && order.events.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Журнал событий</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="relative space-y-4 border-l-2 border-border pl-5">
              {[...order.events]
                .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
                .map((event) => (
                  <li key={event.id} className="relative">
                    <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-card bg-primary/70" />
                    <p className="text-sm text-foreground">{event.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(event.createdAt)} · {event.actorRole === 'BUYER' ? 'Покупатель' : event.actorRole === 'CONFECTIONER' ? 'Кондитер' : 'Система'}
                    </p>
                  </li>
                ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {/* Фотофиксация: рабочие фото и фактическое фото готового изделия — разные доказательства */}
      {(media.length > 0 || !isBuyer) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-foreground">Фотофиксация</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!isBuyer && (
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted/50">
                  <Camera className="h-4 w-4" />
                  {uploading ? 'Загружаем…' : 'Рабочее фото'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void uploadMedia(f, 'PROCESS')
                      e.target.value = ''
                    }}
                  />
                </label>
                {['QUALITY_CHECK', 'READY', 'HANDOVER_PENDING', 'HANDED_OVER', 'COMPLETED'].includes(status) && (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-primary-soft px-3 py-2 text-sm text-primary hover:bg-primary-soft">
                    <Camera className="h-4 w-4" />
                    Фактическое фото изделия
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void uploadMedia(f, 'FINAL_PRODUCT')
                        e.target.value = ''
                      }}
                    />
                  </label>
                )}
                {['HANDOVER_PENDING', 'HANDED_OVER', 'COMPLETED'].includes(status) && (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted/50">
                    <Camera className="h-4 w-4" />
                    Упаковка/передача
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void uploadMedia(f, 'PACKAGING')
                        e.target.value = ''
                      }}
                    />
                  </label>
                )}
              </div>
            )}
            {media.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isBuyer ? 'Кондитер ещё не загружал фото по этому заказу.' : 'Загрузите фото — покупатель увидит фактическое состояние изделия.'}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {media.map((m) => (
                  <figure key={m.id} className="overflow-hidden rounded-lg border">
                    <img src={m.url} alt={m.caption ?? MEDIA_KIND_LABELS[m.kind] ?? 'Фото заказа'} className="aspect-square w-full object-cover" />
                    <figcaption className="px-2 py-1.5 text-xs text-muted-foreground">
                      {MEDIA_KIND_LABELS[m.kind] ?? m.kind}
                      {m.createdAt && <span> · {formatDateTime(m.createdAt)}</span>}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Спор */}
      {dispute && (
        <Card className={dispute.status === 'OPEN' ? 'border-border' : ''}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <FileWarning className="h-5 w-5 text-primary" />
              Спор: {dispute.subject}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge className={dispute.status === 'OPEN' ? 'border-transparent bg-destructive/10 text-destructive' : 'border-transparent bg-success/10 text-success'}>
                {dispute.status === 'OPEN' ? 'На рассмотрении' : dispute.status === 'RESOLVED_FOR_BUYER' ? 'Решён в пользу покупателя' : 'Решён в пользу исполнителя'}
              </Badge>
              <span className="text-muted-foreground">Сумма под риском: {formatMoney(dispute.amountAtRiskKopecks)}</span>
            </div>
            <p className="text-sm text-foreground">{dispute.description}</p>
            {dispute.resolution && (
              <div className="rounded-lg bg-muted/50 p-3 text-sm text-foreground">
                <span className="font-medium">Решение: </span>{dispute.resolution}
              </div>
            )}
            {dispute.events && dispute.events.length > 0 && (
              <ol className="space-y-2 border-l-2 border-border pl-4">
                {dispute.events.map((ev) => (
                  <li key={ev.id}>
                    <p className="text-sm text-foreground">{ev.message}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(ev.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      )}

      <ChatPanel orderId={orderId} />

      {/* Диалог отмены */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Отмена заказа</DialogTitle>
            <DialogDescription>Укажите причину отмены — она будет передана кондитеру.</DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Причина отмены…"
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)} className="border-border text-foreground hover:bg-muted">
              Назад
            </Button>
            <Button
              disabled={busy || !reason.trim()}
              onClick={() => doAction('cancel', reason.trim())}
              className="bg-primary hover:bg-primary-hover"
            >
              Отменить заказ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Диалог спора */}
      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Открыть спор</DialogTitle>
            <DialogDescription>
              Укажите предмет спора и опишите проблему. Средства по заказу будут заблокированы до решения администратора платформы.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="dispute-subject">Предмет спора</Label>
              <Input
                id="dispute-subject"
                value={disputeSubject}
                onChange={(e) => setDisputeSubject(e.target.value)}
                placeholder="Например: изделие не соответствует согласованному дизайну"
                maxLength={120}
              />
            </div>
            <div>
              <Label htmlFor="dispute-description">Описание</Label>
              <Textarea
                id="dispute-description"
                value={disputeDescription}
                onChange={(e) => setDisputeDescription(e.target.value)}
                placeholder="Что именно случилось? Ссылайтесь на согласованные условия и фото…"
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisputeOpen(false)} className="border-border text-foreground hover:bg-muted">
              Назад
            </Button>
            <Button
              disabled={busy || disputeSubject.trim().length < 5 || disputeDescription.trim().length < 10}
              onClick={submitDispute}
              className="bg-primary hover:bg-primary-hover"
            >
              Открыть спор
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Диалог отзыва */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Оцените заказ</DialogTitle>
            <DialogDescription>Поставьте оценки от 1 до 5 по каждому критерию.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {REVIEW_FIELDS.map((field) => (
              <div key={field.key} className="flex items-center justify-between gap-3">
                <Label className="text-foreground">{field.label}</Label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setReviewScores({ ...reviewScores, [field.key]: score })}
                      className={`h-8 w-8 rounded-full text-sm font-medium transition-colors ${
                        reviewScores[field.key] >= score
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground hover:bg-muted'
                      }`}
                      aria-label={`${field.label}: ${score}`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <Textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Комментарий (необязательно)"
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewOpen(false)} className="border-border text-foreground hover:bg-muted">
              Назад
            </Button>
            <Button disabled={busy} onClick={submitReview} className="bg-primary hover:bg-primary-hover">
              Отправить отзыв
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
