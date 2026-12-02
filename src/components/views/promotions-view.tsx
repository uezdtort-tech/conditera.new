'use client'

import { Check, Gift, Percent, Users, Star } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useApp } from '@/lib/store'
import {
  welcomeBonus,
  referralProgram,
  loyaltyTiers,
  promoCodeMechanics,
  promoRules,
  giftCertificateTeaser,
} from '@/lib/content/promotions'

const formatRub = (n: number) => n.toLocaleString('ru-RU') + ' ₽'

export function PromotionsView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Акции и бонусы — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Выгодно с «Уездным кондитером»</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Акции и бонусы
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Бонусы за регистрацию, кэшбэк по уровням лояльности, промокоды и подарочные сертификаты —
          всё работает внутри платформы и учитывается в одном бонусном счёте.
        </p>
      </section>

      {/* Приветственные бонусы и реферальная программа */}
      <section aria-label="Приветственные бонусы и реферальная программа" className="mt-10 grid gap-4 md:grid-cols-2">
        <article className="flex flex-col rounded-xl border bg-card p-6">
          <Gift className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="font-display mt-3 text-xl font-bold text-foreground">
            Приветственный бонус {formatRub(welcomeBonus.amount)}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{welcomeBonus.description}</p>
          <ul className="mt-4 space-y-2">
            {welcomeBonus.details.map((d) => (
              <li key={d} className="flex gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {d}
              </li>
            ))}
          </ul>
        </article>

        <article className="flex flex-col rounded-xl border bg-card p-6">
          <Users className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="font-display mt-3 text-xl font-bold text-foreground">Реферальная программа</h2>
          <p className="mt-2 text-sm text-muted-foreground">{referralProgram.description}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/60 p-4 text-center">
              <p className="font-display text-2xl font-bold text-primary">{formatRub(referralProgram.inviterReward)}</p>
              <p className="mt-1 text-xs text-muted-foreground">пригласившему</p>
            </div>
            <div className="rounded-lg bg-muted/60 p-4 text-center">
              <p className="font-display text-2xl font-bold text-primary">{formatRub(referralProgram.newMemberReward)}</p>
              <p className="mt-1 text-xs text-muted-foreground">новому участнику</p>
            </div>
          </div>
          <ul className="mt-4 space-y-2">
            {referralProgram.conditions.map((c) => (
              <li key={c} className="flex gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </article>
      </section>

      {/* Уровни лояльности */}
      <section aria-label="Уровни лояльности" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Уровни лояльности</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Кэшбэк начисляется баллами после закрытия заказа и списывается на следующие покупки.
          Уровень пересчитывается автоматически каждые 3 месяца.
        </p>
        <div className="mt-6 overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Уровень</TableHead>
                <TableHead>Кэшбэк</TableHead>
                <TableHead>Условие</TableHead>
                <TableHead>Преимущества</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loyaltyTiers.map((tier) => (
                <TableRow key={tier.name}>
                  <TableCell>
                    <span className="inline-flex items-center gap-2 font-semibold text-foreground">
                      <Star
                        className={
                          'h-4 w-4 ' +
                          (tier.name === 'Platinum' || tier.name === 'Gold' ? 'text-amber-600' : 'text-primary')
                        }
                        aria-hidden
                      />
                      {tier.name}
                    </span>
                  </TableCell>
                  <TableCell className="font-semibold text-primary">{tier.cashback}%</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{tier.requirement}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{tier.perks.join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Промокоды */}
      <section aria-label="Промокоды" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Промокоды</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {promoCodeMechanics.map((m) => (
            <article key={m.kind} className="rounded-xl border bg-card p-6">
              <Percent className="h-6 w-6 text-amber-600" aria-hidden />
              <h3 className="mt-3 font-semibold text-foreground">{m.kind}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{m.description}</p>
              <p className="mt-3 rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">{m.example}</p>
            </article>
          ))}
        </div>
        <ul className="mt-4 rounded-xl border border-dashed border-border bg-muted/40 p-4">
          {promoRules.map((r) => (
            <li key={r} className="flex gap-2 py-1 text-sm text-muted-foreground">
              <span aria-hidden className="text-primary">—</span>
              {r}
            </li>
          ))}
        </ul>
      </section>

      {/* Сертификаты */}
      <section aria-label="Подарочные сертификаты" className="mt-10">
        <article className="flex flex-col items-start justify-between gap-4 rounded-xl border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <Badge variant="outline" className="border-border text-primary">Скоро и уже работает</Badge>
            <h2 className="font-display mt-2 text-xl font-bold text-foreground">{giftCertificateTeaser.title}</h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">{giftCertificateTeaser.description}</p>
          </div>
          <Button
            variant="outline"
            className="min-h-11 w-fit shrink-0 border-border px-6 text-primary hover:bg-primary-soft hover:text-primary"
            onClick={() => navigate({ name: 'certificates' })}
          >
            Смотреть сертификаты
          </Button>
        </article>
      </section>

      {/* CTA */}
      <section
        aria-label="Регистрация"
        className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <h2 className="font-display text-xl font-bold">Заберите {formatRub(welcomeBonus.amount)} на первый заказ</h2>
          <p className="mt-2 text-sm text-white/80">
            Зарегистрируйтесь, подтвердите телефон — и бонус сразу появится на счёте.
          </p>
        </div>
        <Button
          size="lg"
          className="min-h-11 w-fit shrink-0 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
          onClick={() => navigate({ name: 'auth', mode: 'register' })}
        >
          Зарегистрироваться
        </Button>
      </section>
    </div>
  )
}
