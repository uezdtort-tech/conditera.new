'use client'

import {
  CakeSlice,
  Blend,
  Flower2,
  Brush,
  Candy,
  GraduationCap,
  Building2,
  MonitorPlay,
  MapPin,
  CalendarDays,
  ArrowRight,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'

const directions = [
  {
    icon: CakeSlice,
    title: 'Бисквиты',
    description: 'Классические и миндальные бисквиты, шифон, колибри — тесто, выпечка и разрезание без крошек.',
  },
  {
    icon: Blend,
    title: 'Крема и меренги',
    description: 'Швейцарская и итальянская меренга, крем-чиз, ганаш и кремы, стабильные при жаре.',
  },
  {
    icon: Flower2,
    title: 'Лепка цветов',
    description: 'Цветы из мастики и сахарной пасты: пионы, розы, эустомы — от проволочного каркаса до сборки букета.',
  },
  {
    icon: Brush,
    title: 'Роспись торта',
    description: 'Надписи от руки, роспись кремом, работа с кондитерским маркером и трафаретами.',
  },
  {
    icon: Candy,
    title: 'Карамель и шоколад',
    description: 'Карамель для декора, темперирование шоколада, конфеты и каллеты.',
  },
]

const formats = [
  {
    icon: Building2,
    title: 'Офлайн-студия',
    description: 'Занятия в кондитерских студиях-партнёрах: оборудование, ингредиенты и фартук на месте.',
  },
  {
    icon: MonitorPlay,
    title: 'Онлайн',
    description: 'Вебинары и видеоразборы с проверкой домашних заданий преподавателем.',
  },
  {
    icon: MapPin,
    title: 'Запись у кондитера',
    description: 'Индивидуальное занятие в своём городе у мастера с платформы — на его кухне или у вас дома.',
  },
]

const steps = [
  'Выберите направление и формат на этой странице.',
  'Найдите преподавателя среди кондитеров платформы и посмотрите отзывы.',
  'Напишите мастеру через карточку профиля: тема, дата, уровень подготовки.',
  'Оплатите занятие через безопасную сделку — деньги резервируются до проведения урока.',
]

export function LessonsView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Обучение и мастер-классы — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Школа «Уездного кондитера»</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Обучение и мастер-классы
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Занятия от кондитеров платформы: от первого бисквита до ажурной мастики. Учиться можно в студии,
          онлайн или у мастера в своём городе.
        </p>
      </section>

      <section aria-label="Направления обучения" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Направления обучения</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {directions.map((d) => (
            <article key={d.title} className="rounded-xl border bg-card p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft">
                <d.icon className="h-5 w-5 text-primary" aria-hidden />
              </span>
              <h3 className="font-display mt-3 text-lg font-bold text-foreground">{d.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{d.description}</p>
            </article>
          ))}
          <article className="flex flex-col justify-center rounded-xl border border-dashed border-border bg-muted/40 p-6">
            <GraduationCap className="h-6 w-6 text-amber-600" aria-hidden />
            <h3 className="mt-3 font-semibold text-foreground">Не нашли тему?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Напишите кондитеру напрямую — многие ведут индивидуальные занятия по вашему запросу.
            </p>
            <Button
              variant="outline"
              className="mt-4 min-h-11 w-fit border-border px-5 text-primary hover:bg-primary-soft hover:text-primary"
              onClick={() => navigate({ name: 'masters' })}
            >
              Смотреть кондитеров <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </article>
        </div>
      </section>

      <section aria-label="Форматы занятий" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Форматы</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {formats.map((f) => (
            <article key={f.title} className="rounded-xl border bg-card p-6">
              <f.icon className="h-6 w-6 text-primary" aria-hidden />
              <h3 className="mt-3 font-semibold text-foreground">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-label="Как записаться" className="mt-10">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Как записаться</h2>
        <ol className="mt-6 space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-4 rounded-xl border bg-card p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                {i + 1}
              </span>
              <p className="text-sm leading-relaxed text-foreground">{s}</p>
            </li>
          ))}
        </ol>
        <Button
          variant="outline"
          className="mt-6 min-h-11 border-border px-6 text-primary hover:bg-primary-soft hover:text-primary"
          onClick={() => navigate({ name: 'masters' })}
        >
          <Users className="h-4 w-4" aria-hidden /> Смотреть кондитеров
        </Button>
      </section>

      <section aria-label="Расписание" className="mt-10">
        <div className="rounded-xl border border-dashed border-border bg-muted/50 p-6">
          <CalendarDays className="h-6 w-6 text-amber-600" aria-hidden />
          <h2 className="font-display mt-3 text-lg font-bold text-foreground">Расписание студий</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Расписание студий публикуется по мере подключения ателье. Подпишитесь на уведомления,
            чтобы узнать первыми о наборах в вашем городе.
          </p>
        </div>
      </section>

      <section
        aria-label="Стать преподавателем"
        className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <h2 className="font-display text-xl font-bold">Ведёте мастер-классы?</h2>
          <p className="mt-2 text-sm text-white/80">
            Подключите занятия к платформе: анкета, расписание, запись учеников и оплата через безопасную сделку.
          </p>
        </div>
        <Button
          size="lg"
          className="min-h-11 w-fit shrink-0 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
          onClick={() => navigate({ name: 'auth', mode: 'register' })}
        >
          Стать преподавателем <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </section>
    </div>
  )
}
