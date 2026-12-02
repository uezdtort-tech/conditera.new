'use client'

import { useState } from 'react'
import { Check, Gift, Clock, KeyRound, Ticket, ArrowRight, Baby, Building2, Heart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'

const denominations = [500, 1000, 3000, 5000, 10000]

const howItWorks = [
  {
    title: 'Выберите номинал',
    description: 'Укажите сумму сертификата и количество — от 500 до 10 000 рублей.',
  },
  {
    title: 'Получите код на email',
    description:
      'После оплаты код придёт на вашу почту вместе с открыткой для получателя — можно переслать или распечатать.',
  },
  {
    title: 'Примените при заказе',
    description: 'В поле «Промокод» на шаге оформления заказа введите код сертификата — сумма спишется с его баланса.',
  },
]

const rules = [
  'Сертификат действует 12 месяцев с даты покупки; продлить или обменять на деньги нельзя.',
  'Сертификат не суммируется с другими сертификатами и промокодами в одном заказе.',
  'Остаток сохраняется: если заказ дешевле номинала, разница остаётся на балансе сертификата до конца срока.',
  'Сертификатом можно оплатить любое изделие, услугу или товар на платформе.',
  'Бонусный счёт лояльности при оплате сертификатом начисляется как обычно.',
]

const giftIdeas = [
  {
    icon: Baby,
    title: 'Детям и подросткам',
    description: 'Сертификат на мастер-класс — день рождения с уроком по капкейкам запомнится лучше мешка конфет.',
  },
  {
    icon: Building2,
    title: 'Коллегам',
    description: 'Корпоративный подарок без риска «не угадать с сортом» — получатель сам выберет десерт.',
  },
  {
    icon: Heart,
    title: 'Близким',
    description: 'Торт на заказ от любимого кондитера — подарок, который точно съедят в подходящий момент.',
  },
]

const formatRub = (n: number) => n.toLocaleString('ru-RU') + ' ₽'

export function CertificatesView() {
  const { navigate } = useApp()
  const [selected, setSelected] = useState<number>(1000)

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Подарочные сертификаты — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Подарок без риска не угадать</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Подарочные сертификаты
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Сертификат «Уездного кондитера» — баланс, который получатель тратит на любой раздел платформы:
          торты, десерты, услуги праздника или инструменты.
        </p>
      </section>

      {/* Номиналы */}
      <section aria-label="Выбор номинала" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Выберите номинал</h2>
        <div
          role="radiogroup"
          aria-label="Номиналы сертификатов"
          className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
        >
          {denominations.map((d) => (
            <button
              key={d}
              role="radio"
              aria-checked={selected === d}
              aria-label={`Сертификат на ${formatRub(d)}`}
              onClick={() => setSelected(d)}
              className={
                'flex min-h-24 flex-col items-center justify-center rounded-xl border-2 p-4 transition-all ' +
                (selected === d
                  ? 'border-primary bg-primary-soft shadow-md'
                  : 'border-border bg-card hover:border-primary/40')
              }
            >
              <Ticket
                className={'h-6 w-6 ' + (selected === d ? 'text-primary' : 'text-muted-foreground')}
                aria-hidden
              />
              <span
                className={
                  'font-display mt-2 text-xl font-bold ' + (selected === d ? 'text-primary' : 'text-foreground')
                }
              >
                {formatRub(d)}
              </span>
              {selected === d && <Check className="mt-1 h-4 w-4 text-primary" aria-hidden />}
            </button>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            size="lg"
            className="min-h-11 bg-primary px-8 hover:bg-primary-hover"
            onClick={() => navigate({ name: 'auth', mode: 'login' })}
          >
            Купить сертификат <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
          <p className="text-sm text-muted-foreground">Войдите, чтобы приобрести сертификат на {formatRub(selected)}</p>
        </div>
        <p className="mt-4 inline-flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/50 p-3 text-sm text-muted-foreground">
          <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          Срок действия сертификата — 12 месяцев с даты покупки.
        </p>
      </section>

      {/* Как работает */}
      <section aria-label="Как работает сертификат" className="mt-12">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Как это работает</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {howItWorks.map((s, i) => (
            <article key={s.title} className="rounded-xl border bg-card p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.description}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted-foreground">
          <KeyRound className="h-4 w-4 text-amber-600" aria-hidden />
          Код сертификата вводится в поле «Промокод» при оформлении заказа.
        </p>
      </section>

      {/* Правила */}
      <section aria-label="Правила использования" className="mt-12">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Правила платформы</h2>
        <ul className="mt-6 rounded-xl border bg-card p-6">
          {rules.map((r) => (
            <li key={r} className="flex gap-3 py-2 text-sm leading-relaxed text-muted-foreground">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      </section>

      {/* Кому подарить */}
      <section aria-label="Кому подарить" className="mt-12">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Кому подарить</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {giftIdeas.map((idea) => (
            <article key={idea.title} className="rounded-xl border bg-card p-6">
              <idea.icon className="h-6 w-6 text-amber-600" aria-hidden />
              <h3 className="mt-3 font-semibold text-foreground">{idea.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{idea.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section
        aria-label="Купить сертификат"
        className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <Gift className="h-8 w-8" aria-hidden />
          <h2 className="font-display mt-3 text-xl font-bold">
            Сертификат на {formatRub(selected)} готов к покупке
          </h2>
          <p className="mt-2 text-sm text-white/80">
            Код придёт на email сразу после оплаты — останется передать подарок.
          </p>
        </div>
        <Button
          size="lg"
          className="min-h-11 w-fit shrink-0 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
          onClick={() => navigate({ name: 'auth', mode: 'login' })}
        >
          Купить сертификат <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </section>
    </div>
  )
}
