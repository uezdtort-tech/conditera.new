'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BadgeCheck, ChefHat, MapPin, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, formatMoney, formatRating } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { MasterBrief } from '@/types'

/* Русская плюрализация для «отзыв» и «заказ» */
function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

const reviewWord = (n: number) => pluralRu(n, 'отзыв', 'отзыва', 'отзывов')
const orderWord = (n: number) => pluralRu(n, 'заказ', 'заказа', 'заказов')

export function MastersView() {
  const { navigate } = useApp()
  const [masters, setMasters] = useState<MasterBrief[] | null>(null)
  const [city, setCity] = useState<string>('all')

  useEffect(() => {
    api<{ masters: MasterBrief[] }>('/api/masters')
      .then((d) => setMasters(d.masters))
      .catch(() => setMasters([]))
  }, [])

  const cities = useMemo(() => {
    const set = new Set<string>()
    for (const m of masters ?? []) {
      const c = m.profile?.city ?? m.city
      if (c) set.add(c)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'))
  }, [masters])

  const visible = useMemo(() => {
    if (!masters) return null
    if (city === 'all') return masters
    return masters.filter((m) => (m.profile?.city ?? m.city) === city)
  }, [masters, city])

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('')

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
          Кондитеры платформы
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Проверенные мастера «Уездного кондитера»: подтверждённые отзывы, защищённые сделки
          и честные рейтинги по шести критериям.
        </p>
      </div>

      {/* Фильтр по городу */}
      {cities.length > 0 && (
        <div className="mt-6" aria-label="Фильтр по городу">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCity('all')}
              aria-label="Все города"
              aria-pressed={city === 'all'}
              className={`min-h-11 rounded-full border px-4 py-2 text-sm transition-colors ${
                city === 'all'
                  ? 'border-primary bg-primary-soft font-medium text-primary'
                  : 'border-border bg-card text-foreground hover:bg-muted'
              }`}
            >
              Все города
            </button>
            {cities.map((c) => (
              <button
                key={c}
                onClick={() => setCity(c)}
                aria-label={`Мастера в городе ${c}`}
                aria-pressed={city === c}
                className={`min-h-11 rounded-full border px-4 py-2 text-sm transition-colors ${
                  city === c
                    ? 'border-primary bg-primary-soft font-medium text-primary'
                    : 'border-border bg-card text-foreground hover:bg-muted'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Список мастеров */}
      <div className="mt-6">
        {visible === null ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-80 rounded-2xl" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
            <ChefHat className="mx-auto h-10 w-10 text-primary" aria-hidden />
            <p className="mt-4 text-lg font-medium text-foreground">
              {masters !== null && masters.length === 0
                ? 'Кондитеров пока нет'
                : 'В этом городе пока нет мастеров'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              {masters !== null && masters.length === 0
                ? 'Платформа только начинает работу. Если вы кондитер — станьте одним из первых мастеров «Уездного кондитера»: витрина, заказы и защищённые выплаты уже доступны.'
                : 'Попробуйте выбрать другой город — возможно, нужный мастер работает рядом.'}
            </p>
            {masters !== null && masters.length === 0 ? (
              <Button
                className="mt-6 h-11 bg-primary px-6 hover:bg-primary-hover"
                onClick={() => navigate({ name: 'auth', mode: 'register' })}
              >
                Стать кондитером
              </Button>
            ) : (
              <Button
                variant="outline"
                className="mt-6 h-11 border-border px-6 text-primary hover:bg-primary-soft hover:text-primary"
                onClick={() => setCity('all')}
              >
                Показать всех мастеров
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((m) => {
              const p = m.profile
              const name = p?.displayName ?? m.name
              const cityName = p?.city ?? m.city ?? '—'

              /* Чипсы — только из реально существующих данных профиля */
              const chips: string[] = []
              if (p?.verified) chips.push('Проверен')
              if (p?.about && /ручн/i.test(p.about)) chips.push('Ручная работа')
              if ((p?.deliveryRadiusKm ?? 0) > 0) chips.push('Доставка по городу')
              const visibleChips = chips.slice(0, 3)

              /* Статистика — только те показатели, что вернул API */
              const ordersDone = p?.ordersDone ?? 0
              const stats: string[] = [`${ordersDone} ${orderWord(ordersDone)}`]
              if ((p?.deliveryRadiusKm ?? 0) > 0) {
                stats.push(`${p?.deliveryRadiusKm} км доставки`)
              }
              if (typeof p?.minOrderKopecks === 'number' && p.minOrderKopecks > 0) {
                stats.push(`мин. заказ ${formatMoney(p.minOrderKopecks)}`)
              }

              return (
                <article
                  key={m.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-md"
                >
                  {/* Баннер */}
                  <div className="relative h-24 w-full bg-primary-soft sm:h-28">
                    {p?.avatarUrl ? (
                      <img
                        src={p.avatarUrl}
                        alt=""
                        aria-hidden
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center font-display text-xl italic sm:text-2xl ${
                        p?.avatarUrl
                          ? 'text-white drop-shadow-md'
                          : 'text-primary/50'
                      }`}
                    >
                      Вкусное здесь
                    </span>
                  </div>

                  <div className="relative flex flex-1 flex-col px-4 pb-5 sm:px-5">
                    {/* Аватар, перекрывающий баннер */}
                    <div className="-mt-8 flex items-end justify-between">
                      {p?.avatarUrl ? (
                        <img
                          src={p.avatarUrl}
                          alt={`Аватар мастера ${name}`}
                          className="h-16 w-16 rounded-full border-4 border-card object-cover shadow-sm"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-card bg-primary text-lg font-semibold text-primary-foreground shadow-sm"
                        >
                          {initials(name)}
                        </span>
                      )}
                      {p?.verified && (
                        <span
                          className="flex items-center gap-1 text-success"
                          title="Мастер проверен платформой"
                        >
                          <BadgeCheck className="h-5 w-5" aria-hidden />
                          <span className="sr-only">Проверен платформой</span>
                        </span>
                      )}
                    </div>

                    {/* Имя */}
                    <h2 className="mt-2.5 flex items-center gap-1.5 truncate text-lg font-semibold text-foreground">
                      <span className="truncate">{name}</span>
                      {p?.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-success" aria-hidden />}
                    </h2>

                    {/* Рейтинг и город */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="flex items-center gap-1">
                        <Star className="h-4 w-4 fill-primary text-primary" aria-hidden />
                        <span className="font-medium text-foreground">
                          {formatRating(p?.ratingAvg ?? 0)}
                        </span>
                        {p && p.ratingCount > 0 && (
                          <span className="text-muted-foreground">
                            ({p.ratingCount} {reviewWord(p.ratingCount)})
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" aria-hidden />
                        {cityName}
                      </span>
                    </div>

                    {/* Чипсы */}
                    {visibleChips.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {visibleChips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* О мастере */}
                    {p?.about && (
                      <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{p.about}</p>
                    )}

                    <div className="flex-1" />

                    {/* Статистика */}
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
                      {stats.map((s) => (
                        <span key={s}>{s}</span>
                      ))}
                    </div>

                    {/* Ссылка на мастера */}
                    <span className="mt-3 flex items-center gap-1.5 text-sm font-medium text-primary transition-transform duration-200 group-hover:translate-x-0.5">
                      Подробнее о мастере
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </span>
                  </div>

                  {/* Кликабельная область всей карточки (доступность с клавиатуры) */}
                  <button
                    type="button"
                    className="absolute inset-0 z-10 cursor-pointer rounded-2xl"
                    aria-label={`Подробнее о мастере ${name}`}
                    onClick={() => navigate({ name: 'master', masterId: m.id })}
                  >
                    <span className="sr-only">Подробнее о мастере</span>
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* CTA для кондитеров */}
      <section className="mt-10 rounded-2xl bg-primary p-8 text-white" aria-label="Приглашение кондитеров">
        <ChefHat className="h-8 w-8" aria-hidden />
        <h2 className="mt-3 text-xl font-bold">Станьте кондитером «Уездного кондитера»</h2>
        <p className="mt-2 max-w-xl text-sm text-white/80">
          Разместите витрину, принимайте заказы и получайте выплаты после подтверждённой
          передачи заказа. Регистрация занимает пару минут.
        </p>
        <Button
          variant="outline"
          className="mt-5 min-h-11 w-fit border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
          onClick={() => navigate({ name: 'auth', mode: 'register' })}
        >
          Стать кондитером
        </Button>
      </section>
    </div>
  )
}
