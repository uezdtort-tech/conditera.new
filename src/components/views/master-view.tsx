'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, BadgeCheck, Cake, ChefHat, MapPin, MessageSquareQuote, Package,
  ShoppingBag, Star, Truck, Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { api, formatDate, formatMoney, formatRating } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import { ProductCard } from '@/components/product-card'
import type { MasterPage } from '@/types'

const CRITERIA_LABELS: Array<{ key: keyof MasterPage['criteriaAvg']; label: string }> = [
  { key: 'taste', label: 'Вкус' },
  { key: 'look', label: 'Вид' },
  { key: 'accuracy', label: 'Соответствие проекту' },
  { key: 'communication', label: 'Общение' },
  { key: 'timing', label: 'Сроки' },
  { key: 'deliveryScore', label: 'Доставка' },
]

function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

const reviewWord = (n: number) => pluralRu(n, 'отзыв', 'отзыва', 'отзывов')
const orderWord = (n: number) => pluralRu(n, 'заказ', 'заказа', 'заказов')

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

/* Человекочитаемые формы организационной деятельности */
const ACTIVITY_LABELS: Record<string, string> = {
  SELF_EMPLOYED: 'Самозанятый',
  IP: 'ИП',
  LLC: 'ООО',
  STUDIO: 'Кондитерская студия',
  HOME: 'Домашний кондитер',
}

function Stars({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`Оценка ${value} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${i <= Math.round(value) ? 'fill-primary text-primary' : 'text-muted-foreground/40'}`}
          aria-hidden
        />
      ))}
    </span>
  )
}

export function MasterView({ masterId }: { masterId: string }) {
  const { navigate } = useApp()
  const [data, setData] = useState<MasterPage | null>(null)
  const [notFound, setNotFound] = useState(false)
  const portfolioRef = useRef<HTMLElement>(null)

  // Компонент рендерится с key={masterId} — смена мастера пересоздаёт его,
  // поэтому сбрасывать состояние вручную не нужно
  useEffect(() => {
    api<MasterPage>(`/api/masters/${masterId}`)
      .then(setData)
      .catch(() => setNotFound(true))
  }, [masterId])

  const scrollToPortfolio = () =>
    portfolioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  if (notFound) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <ChefHat className="mx-auto h-10 w-10 text-primary" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold text-foreground">Кондитер не найден</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Возможно, мастер покинул платформу или ссылка устарела.
        </p>
        <Button className="mt-6 bg-primary hover:bg-primary-hover" onClick={() => navigate({ name: 'masters' })}>
          Все кондитеры
        </Button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Skeleton className="h-48 rounded-2xl" />
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  const { master, products, reviews, criteriaAvg } = data
  const p = master.profile
  const name = p?.displayName ?? master.name
  const cityName = p?.city ?? master.city ?? '—'
  const overall = reviews.length > 0
    ? Math.round((reviews.reduce((s, r) => s + (r.taste + r.look + r.accuracy + r.communication + r.timing + r.deliveryScore) / 6, 0) / reviews.length) * 10) / 10
    : 0

  const stats = [
    { icon: <ShoppingBag className="h-4 w-4" />, label: `${p?.ordersDone ?? 0} ${orderWord(p?.ordersDone ?? 0)} выполнено` },
    { icon: <Package className="h-4 w-4" />, label: `${products.length} ${pluralRu(products.length, 'изделие', 'изделия', 'изделий')} в витрине` },
    ...(p?.deliveryRadiusKm ? [{ icon: <Truck className="h-4 w-4" />, label: `Доставка до ${p.deliveryRadiusKm} км` }] : []),
    ...(p?.minOrderKopecks ? [{ icon: <Wallet className="h-4 w-4" />, label: `Мин. заказ ${formatMoney(p.minOrderKopecks)}` }] : []),
  ]

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <button
        onClick={() => navigate({ name: 'masters' })}
        className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Все кондитеры
      </button>

      {/* --- Шапка профиля --- */}
      <section className="mt-4 overflow-hidden rounded-2xl border bg-card" aria-label={`Профиль кондитера ${name}`}>
        <div className="relative h-28 bg-primary-soft sm:h-36">
          {p?.avatarUrl && <img src={p.avatarUrl} alt="" aria-hidden className="h-full w-full object-cover" />}
          {!p?.avatarUrl && (
            <span aria-hidden className="absolute inset-0 flex items-center justify-center font-display text-2xl italic text-primary/50">
              Вкусное здесь
            </span>
          )}
        </div>
        <div className="relative px-4 pb-6 sm:px-6">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
            {p?.avatarUrl ? (
              <img
                src={p.avatarUrl}
                alt={`Аватар мастера ${name}`}
                className="h-20 w-20 rounded-full border-4 border-card object-cover shadow-sm"
              />
            ) : (
              <span
                aria-hidden
                className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-card bg-primary text-xl font-semibold text-primary-foreground shadow-sm"
              >
                {initials(name)}
              </span>
            )}
            <div className="flex flex-wrap gap-2 pb-1">
              {p?.verified && (
                <Badge className="gap-1 bg-primary-soft text-primary hover:bg-primary-soft">
                  <BadgeCheck className="h-3 w-3" /> Проверен платформой
                </Badge>
              )}
              {p?.activityType && ACTIVITY_LABELS[p.activityType] && (
                <Badge variant="outline" className="border-border bg-card text-foreground">
                  {ACTIVITY_LABELS[p.activityType]}
                </Badge>
              )}
            </div>
          </div>

          <h1 className="mt-3 font-display text-2xl font-bold text-foreground sm:text-3xl">{name}</h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
            <span className="flex items-center gap-1.5">
              <Star className="h-4 w-4 fill-primary text-primary" aria-hidden />
              <span className="font-semibold text-foreground">{formatRating(p?.ratingAvg ?? 0)}</span>
              <span className="text-muted-foreground">
                ({p?.ratingCount ?? 0} {reviewWord(p?.ratingCount ?? 0)})
              </span>
            </span>
            <span className="flex items-center gap-1 text-muted-foreground">
              <MapPin className="h-4 w-4" aria-hidden /> {cityName}
            </span>
            {master.createdAt && (
              <span className="text-muted-foreground">на платформе с {formatDate(master.createdAt)}</span>
            )}
          </div>

          {p?.about && (
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">{p.about}</p>
          )}

          {/* Статистика */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-xs text-foreground sm:text-sm">
                <span className="shrink-0 text-primary">{s.icon}</span>
                <span>{s.label}</span>
              </div>
            ))}
          </div>

          <Button
            className="mt-5 h-11 gap-2 bg-primary px-6 hover:bg-primary-hover"
            onClick={scrollToPortfolio}
          >
            <Cake className="h-4 w-4" aria-hidden /> Выбрать изделие мастера
          </Button>
          <Button
            variant="outline"
            className="mt-5 h-11 gap-2 border-primary/40 text-primary hover:bg-primary-soft"
            onClick={() =>
              navigate({
                name: 'catalog',
                confectionerId: master.id,
                confectionerName: name,
              })
            }
          >
            <ShoppingBag className="h-4 w-4" aria-hidden /> Каталог изделий мастера
          </Button>
        </div>
      </section>

      {/* --- Портфолио / примеры работ --- */}
      <section ref={portfolioRef} className="mt-10 scroll-mt-32" aria-label="Примеры работ">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
            Примеры работ и изделия
          </h2>
          <span className="text-sm text-muted-foreground">
            {products.length} {pluralRu(products.length, 'позиция', 'позиции', 'позиций')}
          </span>
        </div>
        {products.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
            <Cake className="mx-auto h-9 w-9 text-primary" aria-hidden />
            <p className="mt-3 text-lg font-medium text-foreground">Витрина пока пуста</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Мастер ещё не разместил готовые изделия. Соберите свой торт — мастер пришлёт персональное предложение.
            </p>
            <Button
              className="mt-5 h-11 bg-primary px-6 hover:bg-primary-hover"
              onClick={() => navigate({ name: 'builder' })}
            >
              Собрать свой торт
            </Button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* --- Отзывы --- */}
      <section className="mt-10" aria-label="Отзывы покупателей">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
            Отзывы покупателей
          </h2>
          {reviews.length > 0 && (
            <span className="flex items-center gap-2 text-sm">
              <Star className="h-4 w-4 fill-primary text-primary" aria-hidden />
              <span className="font-semibold text-foreground">{overall}</span>
              <span className="text-muted-foreground">средняя по {reviews.length} {reviewWord(reviews.length)}</span>
            </span>
          )}
        </div>

        {reviews.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
            <MessageSquareQuote className="mx-auto h-9 w-9 text-primary" aria-hidden />
            <p className="mt-3 text-lg font-medium text-foreground">Отзывов пока нет</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              Отзывы появляются после завершённых заказов: покупатели оценивают вкус, вид, соответствие
              проекту, общение, сроки и доставку.
            </p>
          </div>
        ) : (
          <>
            {/* Средние оценки по критериям */}
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6">
              {CRITERIA_LABELS.map(({ key, label }) => (
                <div key={key} className="text-center">
                  <p className="text-lg font-semibold text-foreground">{criteriaAvg[key].toFixed(1)}</p>
                  <Stars value={criteriaAvg[key]} />
                  <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>

            {/* Список отзывов */}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {reviews.map((r) => {
                const avg = (r.taste + r.look + r.accuracy + r.communication + r.timing + r.deliveryScore) / 6
                return (
                  <article key={r.id} className="rounded-2xl border bg-card p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-foreground">{r.buyer.name}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</p>
                      </div>
                      <div className="text-right">
                        <Stars value={avg} />
                        <p className="mt-0.5 text-xs text-muted-foreground">{avg.toFixed(1)} из 5</p>
                      </div>
                    </div>
                    {r.product && (
                      <button
                        onClick={() => navigate({ name: 'product', productId: r.product!.id })}
                        className="mt-2 text-xs font-medium text-primary hover:underline"
                      >
                        изделие: {r.product.title}
                      </button>
                    )}
                    {r.comment && (
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">«{r.comment}»</p>
                    )}
                    <div className="mt-3 grid grid-cols-3 gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                      {CRITERIA_LABELS.map(({ key, label }) => (
                        <span key={key} className="flex justify-between gap-1">
                          <span>{label}</span>
                          <span className="font-medium text-foreground">{r[key]}</span>
                        </span>
                      ))}
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
