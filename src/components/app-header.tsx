'use client'

import { useEffect, useState } from 'react'
import {
  Cake, Search, ShoppingBag, Bell, User, LayoutDashboard, Menu, X, Heart, ChevronDown,
  Gift, Layers, GraduationCap, Users, Briefcase, Scissors, Sparkles, Building2, UserPlus, Package,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ThemeToggle } from '@/components/theme-toggle'
import { useApp, type View } from '@/lib/store'
import { roleLabel } from '@/lib/roles'
import { api } from '@/lib/api-client'
import type { Category } from '@/types'

type NavItem = { label: string; view: View; icon?: React.ReactNode; trailing?: React.ReactNode }

type NavGroup = {
  key: string
  label: string
  view?: View // прямая ссылка (без выпадающего списка)
  items?: NavItem[]
}

export function AppHeader() {
  const { user, cartCount, unreadNotifications, navigate, logout, view } = useApp()
  const [searchQuery, setSearchQuery] = useState('')
  const [sectionsOpen, setSectionsOpen] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])

  useEffect(() => {
    api<{ categories: Category[] }>('/api/catalog/categories')
      .then((d) => setCategories(d.categories))
      .catch(() => setCategories([]))
  }, [])

  const doSearch = () => {
    if (searchQuery.trim()) {
      navigate({ name: 'catalog', q: searchQuery.trim() })
      setSectionsOpen(false)
    }
  }

  // ---- Структура меню: выпадающие группы + прямые ссылки ----
  // Все пункты из футера продублированы здесь (ТЗ: меню = навигация по всем разделам)
  const groups: NavGroup[] = [
    {
      key: 'catalog',
      label: 'Каталог',
      items: [
        { label: 'Все изделия', view: { name: 'catalog' }, icon: <Layers className="h-4 w-4" /> },
        ...categories.map((c) => ({
          label: `${c.emoji} ${c.name}`,
          view: { name: 'catalog', category: c.slug } as View,
          trailing: (
            <span className="text-xs text-muted-foreground">{c._count?.products ?? 0}</span>
          ),
        })),
      ],
    },
    {
      key: 'buyers',
      label: 'Покупателям',
      items: [
        { label: 'Свой торт (конструктор)', view: { name: 'builder' }, icon: <Cake className="h-4 w-4" /> },
        { label: 'Готовые решения', view: { name: 'ready-made' }, icon: <Package className="h-4 w-4" /> },
        { label: 'Подарочные сертификаты', view: { name: 'certificates' }, icon: <Gift className="h-4 w-4" /> },
        { label: 'Мои заказы', view: { name: 'orders' }, icon: <ShoppingBag className="h-4 w-4" /> },
        { label: 'Индивидуальные заявки', view: { name: 'requests' }, icon: <Sparkles className="h-4 w-4" /> },
      ],
    },
    {
      key: 'masters',
      label: 'Кондитеры',
      items: [
        { label: 'Все кондитеры', view: { name: 'masters' }, icon: <Users className="h-4 w-4" /> },
        { label: 'Рецепты', view: { name: 'recipes' }, icon: <Scissors className="h-4 w-4" /> },
        { label: 'Обучение', view: { name: 'lessons' }, icon: <GraduationCap className="h-4 w-4" /> },
      ],
    },
    {
      key: 'business',
      label: 'Бизнес и партнёры',
      items: [
        { label: 'Тендеры и B2B', view: { name: 'tenders' }, icon: <Briefcase className="h-4 w-4" /> },
        { label: 'Поставщикам', view: { name: 'supplier-shop' }, icon: <Package className="h-4 w-4" /> },
        { label: 'Магазин декора', view: { name: 'decor-shop' }, icon: <Sparkles className="h-4 w-4" /> },
        { label: 'Услуги праздника', view: { name: 'services-shop' }, icon: <Building2 className="h-4 w-4" /> },
        { label: 'Стать кондитером', view: { name: 'auth', mode: 'register' }, icon: <UserPlus className="h-4 w-4" /> },
        { label: 'Кабинет кондитера', view: { name: 'cabinet' }, icon: <LayoutDashboard className="h-4 w-4" /> },
      ],
    },
    { key: 'promotions', label: 'Акции', view: { name: 'promotions' } },
    { key: 'help', label: 'Помощь', view: { name: 'help' } },
    { key: 'about', label: 'О платформе', view: { name: 'about' } },
  ]

  // detail-страницы подсвечивают родительский раздел
  const activeKey =
    view.name === 'recipe' || view.name === 'master' ? 'masters'
    : view.name === 'product' ? 'catalog'
    : view.name === 'order' ? 'buyers'
    : view.name === 'request' ? 'buyers'
    : view.name

  const go = (v: View) => {
    navigate(v)
    setSectionsOpen(false)
  }

  const itemClass = (active: boolean) =>
    `flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
      active ? 'bg-primary-soft font-medium text-primary' : 'text-foreground hover:bg-muted'
    }`

  const renderItems = (items: NavItem[]) =>
    items.map((item, i) => {
      const active =
        ('category' in item.view && item.view.name === 'catalog' && view.name === 'catalog' && 'category' in view && view.category === item.view.category) ||
        (item.view.name !== 'catalog' && activeKey === item.view.name)
      return (
        <DropdownMenuItem
          key={`${item.label}-${i}`}
          onClick={() => go(item.view)}
          className="gap-2"
        >
          {item.icon}
          <span className="flex-1">{item.label}</span>
          {item.trailing}
          {active && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />}
        </DropdownMenuItem>
      )
    })

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <button
          onClick={() => navigate({ name: 'home' })}
          className="flex items-center gap-2 font-bold text-lg text-foreground hover:opacity-80 transition-opacity"
          aria-label="На главную — Уездный кондитер"
        >
          <Cake className="h-7 w-7 text-primary" />
          <span className="hidden sm:inline">Уездный кондитер</span>
        </button>

        <div className="hidden flex-1 md:flex md:justify-center">
          <div className="relative w-full max-w-xl">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && doSearch()}
              placeholder="Найдите торт: «медовик на 12 человек» или «бенто к субботе»"
              className="h-10 w-full rounded-full border bg-muted/50 pl-10 pr-24 text-sm outline-none focus:border-ring focus:bg-card"
              aria-label="Поиск по каталогу"
            />
            <Button
              size="sm"
              onClick={doSearch}
              className="absolute right-1 top-1/2 h-8 -translate-y-1/2 rounded-full bg-primary px-4 hover:bg-primary-hover"
            >
              Найти
            </Button>
          </div>
        </div>

        <nav className="ml-auto flex items-center gap-1" aria-label="Основная навигация">
          {/* Бургер разделов — мобильный */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSectionsOpen((o) => !o)}
            aria-expanded={sectionsOpen}
            aria-label={sectionsOpen ? 'Закрыть меню разделов' : 'Открыть меню разделов'}
          >
            {sectionsOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            onClick={() => navigate({ name: 'favorites' })}
            aria-label="Избранное"
          >
            <Heart className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            onClick={() => navigate({ name: 'cart' })}
            aria-label={`Корзина${cartCount > 0 ? `, товаров: ${cartCount}` : ''}`}
          >
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 && (
              <Badge className="absolute -right-1 -top-1 h-5 min-w-5 rounded-full bg-primary px-1 text-[10px] text-white">
                {cartCount}
              </Badge>
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            onClick={() => navigate({ name: 'notifications' })}
            aria-label="Уведомления"
          >
            <Bell className="h-5 w-5" />
            {unreadNotifications > 0 && (
              <Badge className="absolute -right-1 -top-1 h-5 min-w-5 rounded-full bg-warning px-1 text-[10px] text-white">
                {unreadNotifications}
              </Badge>
            )}
          </Button>

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2">
                  <User className="h-4 w-4" />
                  <span className="hidden lg:inline">{user.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="text-sm font-semibold">{user.name}</div>
                  <div className="text-xs text-muted-foreground">{user.email}</div>
                  <div className="mt-1 text-xs">{roleLabel(user.role)}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* кабинет по роли: покупатель/админ/хаб — единый роутер, кондитер — свой кабинет */}
                {user.role === 'CONFECTIONER' ? (
                  <DropdownMenuItem onClick={() => navigate({ name: 'cabinet' })}>
                    <LayoutDashboard className="mr-2 h-4 w-4" /> Кабинет кондитера
                  </DropdownMenuItem>
                ) : user.role === 'BUYER' ? (
                  <DropdownMenuItem onClick={() => navigate({ name: 'dashboard' })}>
                    <LayoutDashboard className="mr-2 h-4 w-4" /> Мой кабинет
                  </DropdownMenuItem>
                ) : user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? (
                  <DropdownMenuItem onClick={() => navigate({ name: 'dashboard' })}>
                    <LayoutDashboard className="mr-2 h-4 w-4" /> Управление платформой
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => navigate({ name: 'dashboard' })}>
                    <LayoutDashboard className="mr-2 h-4 w-4" /> Кабинет роли
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => navigate({ name: 'orders' })}>
                  <ShoppingBag className="mr-2 h-4 w-4" /> Мои заказы
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate({ name: 'requests' })}>
                  <Cake className="mr-2 h-4 w-4" /> Мои заявки
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => logout()}>Выйти</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              size="sm"
              onClick={() => navigate({ name: 'auth', mode: 'login' })}
              className="bg-primary hover:bg-primary-hover"
            >
              Войти
            </Button>
          )}
        </nav>
      </div>

      {/* мобильный поиск */}
      <div className="border-t px-4 pb-3 pt-2 md:hidden">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && doSearch()}
            placeholder="Найдите торт или кондитера"
            className="h-10 w-full rounded-full border bg-muted/50 pl-10 pr-4 text-sm outline-none focus:border-ring focus:bg-card"
            aria-label="Поиск по каталогу"
          />
        </div>
      </div>

      {/* ВТОРОЕ МЕНЮ — выпадающие группы разделов (десктоп) */}
      <nav className="hidden border-t bg-card md:block" aria-label="Разделы платформы">
        <div className="mx-auto flex h-11 max-w-7xl items-center gap-1 px-4 sm:px-6">
          {groups.map((g) => {
            const active = activeKey === g.key
            if (!g.items) {
              return (
                <button
                  key={g.key}
                  onClick={() => go(g.view!)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm transition-colors ${
                    active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {g.label}
                </button>
              )
            }
            return (
              <DropdownMenu key={g.key}>
                <DropdownMenuTrigger asChild>
                  <button
                    className={`flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 text-sm transition-colors focus:outline-none ${
                      active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {g.label}
                    <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className={
                    g.key === 'catalog'
                      ? 'max-h-[min(28rem,60vh)] w-72 overflow-y-auto'
                      : 'w-72'
                  }
                >
                  <DropdownMenuLabel>{g.label}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {renderItems(g.items)}
                </DropdownMenuContent>
              </DropdownMenu>
            )
          })}
        </div>
      </nav>

      {/* ВТОРОЕ МЕНЮ — раскрывающиеся группы (мобильная) */}
      {sectionsOpen && (
        <div className="max-h-[calc(100vh-8rem)] overflow-y-auto border-t bg-card md:hidden">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-3">
            {groups.map((g) => {
              if (!g.items) {
                const active = activeKey === g.key
                return (
                  <button
                    key={g.key}
                    onClick={() => go(g.view!)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm transition-colors ${
                      active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    {g.label}
                    <ChevronDown className="h-4 w-4 -rotate-90 opacity-50" aria-hidden />
                  </button>
                )
              }
              const active = activeKey === g.key
              return (
                <Collapsible key={g.key} defaultOpen={active}>
                  <CollapsibleTrigger
                    className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors ${
                      active ? 'bg-primary-soft text-primary' : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    {g.label}
                    <ChevronDown className="h-4 w-4 opacity-50 [[data-state=open]>&]:rotate-180" aria-hidden />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pl-2">
                    <div className="mt-1 space-y-0.5">
                      {g.items.map((item, i) => (
                        <button
                          key={`${item.label}-${i}`}
                          onClick={() => go(item.view)}
                          className={itemClass(
                            ('category' in item.view && item.view.name === 'catalog' && view.name === 'catalog' && 'category' in view && view.category === item.view.category) ||
                            (item.view.name !== 'catalog' && activeKey === item.view.name),
                          )}
                        >
                          {item.icon}
                          <span className="flex-1">{item.label}</span>
                          {item.trailing}
                        </button>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </div>
        </div>
      )}
    </header>
  )
}
