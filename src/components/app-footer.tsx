'use client'

import { Cake, ShieldCheck, Phone, Mail } from 'lucide-react'
import { useApp, type View } from '@/lib/store'

type FooterLink = { label: string; view: View }
type FooterColumn = { title: string; links: FooterLink[] }

export function AppFooter() {
  const { navigate } = useApp()
  const year = new Date().getFullYear()

  // Колонки зеркалят группы верхнего меню — футер и навигация не расходятся
  const columns: FooterColumn[] = [
    {
      title: 'Покупателям',
      links: [
        { label: 'Каталог изделий', view: { name: 'catalog' } },
        { label: 'Свой торт (конструктор)', view: { name: 'builder' } },
        { label: 'Готовые решения', view: { name: 'ready-made' } },
        { label: 'Подарочные сертификаты', view: { name: 'certificates' } },
        { label: 'Мои заказы', view: { name: 'orders' } },
        { label: 'Индивидуальные заявки', view: { name: 'requests' } },
      ],
    },
    {
      title: 'Кондитеры и рецепты',
      links: [
        { label: 'Все кондитеры', view: { name: 'masters' } },
        { label: 'Рецепты', view: { name: 'recipes' } },
        { label: 'Обучение', view: { name: 'lessons' } },
        { label: 'Акции и бонусы', view: { name: 'promotions' } },
      ],
    },
    {
      title: 'Бизнес и партнёры',
      links: [
        { label: 'Стать кондитером', view: { name: 'auth', mode: 'register' } },
        { label: 'Кабинет кондитера', view: { name: 'cabinet' } },
        { label: 'Тендеры и B2B', view: { name: 'tenders' } },
        { label: 'Поставщикам', view: { name: 'supplier-shop' } },
        { label: 'Магазин декора', view: { name: 'decor-shop' } },
        { label: 'Услуги праздника', view: { name: 'services-shop' } },
      ],
    },
    {
      title: 'О платформе',
      links: [
        { label: 'О «Уездном кондитере»', view: { name: 'about' } },
        { label: 'Помощь и FAQ', view: { name: 'help' } },
        { label: 'Публичная оферта', view: { name: 'legal', doc: 'offer' } },
        { label: 'Политика конфиденциальности', view: { name: 'legal', doc: 'privacy' } },
        { label: 'Согласие на обработку ПДн', view: { name: 'legal', doc: 'consent' } },
      ],
    },
  ]

  return (
    <footer className="mt-auto border-t bg-muted pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-6">
          {/* Бренд + контакты */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2 font-bold text-foreground">
              <Cake className="h-6 w-6 text-primary" />
              Уездный кондитер
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Маркетплейс: всё сладкое для вашего праздника. Домашние и профессиональные кондитеры, студии, шоколатье и услуги праздника.
            </p>
            <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-primary" />
                <a className="hover:text-primary" href="tel:88005553535">8 800 555-35-35</a>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-primary" />
                <a className="hover:text-primary" href="mailto:hello@conditera.ru">hello@conditera.ru</a>
              </p>
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-card p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <span>
                <span className="font-medium text-foreground">Защита покупателя:</span>{' '}
                оплата резервируется на защищённом счёте сделки и переводится кондитеру только после подтверждения передачи изделия.
              </span>
            </div>
          </div>

          {/* Колонки ссылок — идентичны группам меню */}
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h3 className="text-sm font-semibold text-foreground">{col.title}</h3>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <button
                      onClick={() => navigate(l.view)}
                      className="text-left hover:text-primary"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-8 border-t pt-4 text-xs text-muted-foreground">
          © {year} Уездный кондитер (Conditera). Суммы указаны в рублях; расчёты выполняются в копейках.
          {' '}Каталог, отзывы и финансовые операции в этой сборке — демонстрационные данные (demo), платежи выполняются в тестовом режиме.
        </div>
      </div>
    </footer>
  )
}
