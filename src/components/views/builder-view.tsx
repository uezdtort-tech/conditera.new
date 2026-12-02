'use client'

// ============ КОНСТРУКТОР ТОРТОВ И ИЗДЕЛИЙ (мастер-визард) ============
// Адаптация cake-builder.md под Conditera:
//  — каталог опций с ценами: src/lib/builder-options.ts (клиент и сервер)
//  — единая формула цены: src/lib/builder-pricing.ts (клиентская оценка,
//    серверный пересчёт в POST /api/requests, клиентская цена не доверяется)
//  — шаги мастера по типу изделия, sticky-панель «Ваш заказ», undo/redo.
// Выход — RFQ: заявка уходит выбранным кондитерам, финальная цена — их
// предложения в заявке (RequestOffer), как в сценарии 1 документа.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CalendarDays, ClipboardList, FileText, MapPin, Redo2, Search, Sparkles, Undo2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { api, ApiClientError, formatMoney, formatRating } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import {
  BUILDER_BASES,
  BUILDER_COATINGS,
  BUILDER_DECORATIONS,
  BUILDER_DIETARY,
  BUILDER_FILLINGS,
  BUILDER_FLAVOR_GROUPS,
  BUILDER_OCCASIONS,
  BUILDER_PRODUCT_TYPES,
  BUILDER_SHAPES,
  BUILDER_TIERS,
  getBuilderCoating,
  getBuilderFilling,
  getBuilderProductType,
  type BuilderOption,
  type CatalogFilling,
} from '@/lib/builder-options'
import { calculateBuilderPrice, describeBuilderConfig } from '@/lib/builder-pricing'
import type { CakeRequest, MasterBrief } from '@/types'

// ---------- Конфигурация (снимок для истории) ----------

// Fallback: если /api/fillings недоступен, конструктор работает на статических 12 позициях
const STATIC_FILLINGS: CatalogFilling[] = BUILDER_FILLINGS.map((f) => ({ ...f, variants: [], bases: [] }))

function pluralFillings(n: number): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 'вид'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'вида'
  return 'видов'
}

// ---------- Производственная карта начинки (формат cardJson из seed) ----------
interface FillingTechCard {
  intro?: string
  cardTitle?: string
  components: { title: string; lines: string[] }[]
  steps: string[]
  notes?: string[]
}

interface CustomDecor {
  name: string
  position: string
}

interface BuilderConfig {
  title: string
  productType: string
  occasionId: string
  eventDate: string
  guests: number | null // порции для SERVINGS-типов
  quantity: number | null // штуки для PIECES-типов
  tiers: number | null
  shapeId: string
  baseId: string
  fillingId: string
  coatingId: string
  palette: string
  decorationIds: string[]
  customDecor: CustomDecor[]
  dietaryIds: string[]
  inscription: string
  allergies: string
  comment: string
  budgetMin: string
  budgetMax: string
  city: string
  deliveryType: 'DELIVERY' | 'PICKUP'
  address: string
}

function defaultsForType(productType: string, prev?: BuilderConfig): Pick<BuilderConfig, 'productType' | 'guests' | 'quantity' | 'tiers' | 'shapeId' | 'baseId' | 'fillingId' | 'coatingId' | 'decorationIds' | 'dietaryIds'> {
  const pt = getBuilderProductType(productType)
  return {
    productType,
    guests: pt ? pt.defaultServings : null,
    quantity: pt ? pt.defaultQuantity : null,
    tiers: pt?.hasTiers ? 1 : null,
    shapeId: '',
    baseId: '',
    fillingId: '',
    coatingId: '',
    decorationIds: [],
    dietaryIds: [],
  }
}

function initialConfig(): BuilderConfig {
  return {
    title: '',
    ...defaultsForType('ТОРТ'),
    occasionId: '',
    eventDate: '',
    palette: '',
    customDecor: [],
    inscription: '',
    allergies: '',
    comment: '',
    budgetMin: '',
    budgetMax: '',
    city: '',
    deliveryType: 'DELIVERY',
    address: '',
  }
}

// ---------- История undo/redo (адаптация §4, лимит 50) ----------

const HISTORY_LIMIT = 50

interface HistoryState {
  present: BuilderConfig
  past: BuilderConfig[]
  future: BuilderConfig[]
}

type StepId = 'type' | 'occasion' | 'base' | 'form' | 'filling' | 'coating' | 'extras' | 'delivery' | 'masters'

export function BuilderView() {
  const { navigate, user, loadUser } = useApp()
  const [hist, setHist] = useState<HistoryState>(() => ({ present: initialConfig(), past: [], future: [] }))
  const config = hist.present

  const [stepIndex, setStepIndex] = useState(0)
  const [masters, setMasters] = useState<MasterBrief[]>([])
  const [mastersLoading, setMastersLoading] = useState(false)
  const [masterIds, setMasterIds] = useState<string[]>([])
  const [autoAll, setAutoAll] = useState(true)
  const [sending, setSending] = useState(false)
  // Авторизация по итогам сборки: гость заполняет всю заявку,
  // а вход/регистрация запрашиваются только при отправке (401).
  const [needsAuth, setNeedsAuth] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' })
  const [authLoading, setAuthLoading] = useState(false)
  const [flavorFilter, setFlavorFilter] = useState<string>('all')
  // Начинки — из БД (/api/fillings): у кондитера может быть 50+ видов;
  // до загрузки показываем статический fallback.
  const [fillingsCatalog, setFillingsCatalog] = useState<CatalogFilling[]>(STATIC_FILLINGS)
  const [fillingSearch, setFillingSearch] = useState('')
  // Производственная карта начинки («Начинки.xlsx»): состав с граммовками
  // и шаги технологии — подгружаются по требованию с /api/fillings/[id].
  const [techCard, setTechCard] = useState<{
    filling: CatalogFilling | null
    loading: boolean
    card: FillingTechCard | null
  }>({ filling: null, loading: false, card: null })

  useEffect(() => {
    let cancelled = false
    api<{ fillings?: CatalogFilling[] }>('/api/fillings')
      .then((data) => {
        if (cancelled) return
        if (Array.isArray(data.fillings) && data.fillings.length > 0) setFillingsCatalog(data.fillings)
      })
      .catch(() => {
        // сеть/сервер недоступны — остаёмся на статическом каталоге
      })
    return () => {
      cancelled = true
    }
  }, [])

  const pt = getBuilderProductType(config.productType)!

  // Открыть производственную карту начинки: полная карта грузится лениво,
  // только при запросе покупателя (крупный JSON не тащим в списке каталога).
  // Карта без компонентов и шагов (компактный формат позиций 26–40) считается
  // отсутствующей — диалог показывает состав и краткую технологию из каталога.
  const openTechCard = useCallback((f: CatalogFilling) => {
    setTechCard({ filling: f, loading: true, card: null })
    api<{ filling?: { card?: FillingTechCard | null } }>(`/api/fillings/${f.id}`)
      .then((data) => {
        const raw = data.filling?.card ?? null
        const usable = raw && (raw.components.length > 0 || raw.steps.length > 0) ? raw : null
        setTechCard({ filling: f, loading: false, card: usable })
      })
      .catch(() => {
        setTechCard({ filling: f, loading: false, card: null })
        toast.error('Не удалось загрузить производственную карту')
      })
  }, [])

  // --- история: любой патч пушит снапшот в past, обрывает future (§4) ---
  const update = useCallback((patch: Partial<BuilderConfig>) => {
    setHist((h) => ({
      present: { ...h.present, ...patch },
      past: [...h.past.slice(-(HISTORY_LIMIT - 1)), h.present],
      future: [],
    }))
  }, [])

  const undo = useCallback(() => {
    setHist((h) => {
      if (h.past.length === 0) return h
      return {
        present: h.past[h.past.length - 1],
        past: h.past.slice(0, -1),
        future: [h.present, ...h.future].slice(0, HISTORY_LIMIT),
      }
    })
  }, [])

  const redo = useCallback(() => {
    setHist((h) => {
      if (h.future.length === 0) return h
      return {
        present: h.future[0],
        past: [...h.past, h.present].slice(-HISTORY_LIMIT),
        future: h.future.slice(1),
      }
    })
  }, [])

  // Ctrl+Z / Ctrl+Y — пока конструктор на экране; в полях ввода не срабатывает
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const target = e.target as HTMLElement | null
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])

  // --- шаги мастера зависят от типа изделия (§6) ---
  const steps = useMemo<{ id: StepId; label: string }[]>(() => {
    const defs: { id: StepId; label: string }[] = [
      { id: 'type', label: 'Изделие' },
      { id: 'occasion', label: 'Повод' },
    ]
    if (pt.applicableBases.length > 0) defs.push({ id: 'base', label: 'Основа' })
    if (pt.hasTiers || pt.hasShape) defs.push({ id: 'form', label: 'Форма и ярусы' })
    defs.push(
      { id: 'filling', label: 'Начинка' },
      { id: 'coating', label: 'Покрытие' },
      { id: 'extras', label: 'Декор и пожелания' },
      { id: 'delivery', label: 'Доставка' },
      { id: 'masters', label: 'Кондитеры' },
    )
    return defs
  }, [pt])

  const step = steps[Math.min(stepIndex, steps.length - 1)]

  const canProceed = (s: StepId): true | string => {
    switch (s) {
      case 'base':
        return pt.applicableBases.length === 0 || config.baseId !== '' || 'Выберите основу'
      case 'form':
        return true // ярусы и форма — подсказки кондитеру, необязательны
      case 'filling':
        return !pt.requiresFilling || config.fillingId !== '' || 'Выберите начинку'
      case 'delivery':
        if (!config.city.trim()) return 'Укажите город'
        if (config.deliveryType === 'DELIVERY' && !config.address.trim())
          return 'Укажите адрес доставки или смените способ на самовывоз'
        return true
      default:
        return true
    }
  }

  const nextStep = () => {
    const check = canProceed(step.id)
    if (check !== true) {
      toast.error(check)
      return
    }
    setStepIndex((i) => Math.min(steps.length - 1, i + 1))
    window.scrollTo({ top: 0 })
  }

  const prevStep = () => {
    setStepIndex((i) => Math.max(0, i - 1))
    window.scrollTo({ top: 0 })
  }

  const pickProductType = (id: string) => {
    // §6 шаг 0: выбор типа сбрасывает вкус/оформление и ставит дефолты, авто-переход
    update(defaultsForType(id))
    setFlavorFilter('all')
    setStepIndex(1)
    window.scrollTo({ top: 0 })
  }

  const toggleInList = (list: string[], id: string, max: number, message: string): string[] => {
    if (list.includes(id)) return list.filter((x) => x !== id)
    if (list.length >= max) {
      toast.error(message)
      return list
    }
    return [...list, id]
  }

  // --- кондитеры ---
  const loadMasters = useCallback(async () => {
    setMastersLoading(true)
    try {
      const d = await api<{ masters: MasterBrief[] }>('/api/masters')
      setMasters(d.masters)
    } catch {
      // список кондитеров необязателен для отправки заявки
    } finally {
      setMastersLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadMasters()
  }, [loadMasters])

  const sortedMasters = useMemo(() => {
    // кондитеры города покупателя — первыми
    const city = config.city.trim().toLowerCase()
    if (!city) return masters
    return [...masters].sort((a, b) => {
      const ac = (a.profile?.city ?? a.city ?? '').toLowerCase() === city ? 0 : 1
      const bc = (b.profile?.city ?? b.city ?? '').toLowerCase() === city ? 0 : 1
      return ac - bc
    })
  }, [masters, config.city])

  const toggleMaster = (id: string) => {
    setMasterIds((prev) => toggleInList(prev, id, 5, 'Можно выбрать не более 5 кондитеров'))
    setAutoAll(false)
  }

  // --- отправка RFQ ---
  const numOrNull = (v: string): number | undefined => {
    const n = Number(v)
    return v !== '' && Number.isFinite(n) ? n : undefined
  }

  const submit = async () => {
    if (!config.title.trim()) {
      toast.error('Укажите название изделия')
      setStepIndex(0)
      return
    }
    if (!config.city.trim()) {
      toast.error('Укажите город')
      setStepIndex(steps.findIndex((s) => s.id === 'delivery'))
      return
    }
    setSending(true)
    try {
      const occasionLabel = BUILDER_OCCASIONS.find((o) => o.id === config.occasionId)?.label
      const shapeLabel = BUILDER_SHAPES.find((s) => s.id === config.shapeId)?.label
      const payload: Record<string, unknown> = {
        title: config.title.trim(),
        productType: config.productType,
        occasion: occasionLabel,
        eventDate: config.eventDate || undefined,
        guests: pt.unit === 'SERVINGS' ? (config.guests ?? undefined) : undefined,
        quantity: pt.unit === 'PIECES' ? (config.quantity ?? undefined) : undefined,
        tiers: pt.hasTiers ? (config.tiers ?? undefined) : undefined,
        shape: shapeLabel || undefined,
        // идентификаторы каталога — сервер валидирует и пересчитывает оценку
        base: config.baseId || undefined,
        filling: config.fillingId || undefined,
        coating: config.coatingId || undefined,
        dietaryIds: config.dietaryIds.length > 0 ? config.dietaryIds : undefined,
        decorIds: config.decorationIds.length > 0 ? config.decorationIds : undefined,
        palette: config.palette.trim() || undefined,
        inscription: config.inscription.trim() || undefined,
        decorations: config.customDecor
          .filter((d) => d.name.trim())
          .map((d) => ({ name: d.name.trim(), position: d.position.trim(), scale: '100' })),
        allergies: config.allergies.trim() || undefined,
        budgetMin: numOrNull(config.budgetMin),
        budgetMax: numOrNull(config.budgetMax),
        city: config.city.trim(),
        address: config.deliveryType === 'DELIVERY' ? config.address.trim() || undefined : undefined,
        deliveryType: config.deliveryType,
        comment: config.comment.trim() || undefined,
      }
      if (!autoAll && masterIds.length > 0) payload.masterIds = masterIds

      const data = await api<{ request: CakeRequest; invited: number }>('/api/requests', {
        method: 'POST',
        body: payload,
      })
      toast.success(`Заявка отправлена ${data.invited} кондитерам`)
      navigate({ name: 'requests' })
    } catch (err) {
      // 401 может прийти и как ApiClientError, и как ошибка с полем status
      // (дублирование модулей при HMR ломает instanceof)
      const status =
        err instanceof ApiClientError
          ? err.status
          : (err as { status?: number } | null)?.status
      if (status === 401) {
        // Заявка сохранена в форме — просим войти/зарегистрироваться здесь же
        setNeedsAuth(true)
        toast.info('Заявка готова — подтвердите аккаунт, чтобы отправить её кондитерам')
      } else {
        toast.error(err instanceof Error ? err.message : 'Не удалось отправить заявку')
      }
    } finally {
      setSending(false)
    }
  }

  const doInlineAuth = async (emailOverride?: string, passwordOverride?: string) => {
    setAuthLoading(true)
    try {
      if (authMode === 'login') {
        await api('/api/auth/login', {
          method: 'POST',
          body: {
            email: emailOverride ?? authForm.email,
            password: passwordOverride ?? authForm.password,
          },
        })
      } else {
        await api('/api/auth/register', {
          method: 'POST',
          body: {
            name: authForm.name,
            email: authForm.email,
            password: authForm.password,
            city: config.city.trim() || undefined,
            role: 'BUYER',
          },
        })
      }
      await loadUser()
      setNeedsAuth(false)
      toast.success('Аккаунт подтверждён — отправляем заявку…')
      await submit()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось выполнить вход')
    } finally {
      setAuthLoading(false)
    }
  }

  // --- оценка для панели «Ваш заказ» (клиентская оценка, не отправляется) ---
  const estimate = calculateBuilderPrice({
    productType: config.productType,
    base: config.baseId || null,
    filling: config.fillingId || null,
    coating: config.coatingId || null,
    fillingsCatalog,
    decorationIds: config.decorationIds,
    customDecorations: config.customDecor.map((d) => d.name),
    dietaryIds: config.dietaryIds,
    servings: config.guests,
    quantity: config.quantity,
  })

  const filteredFillings = useMemo(() => {
    const q = fillingSearch.trim().toLowerCase()
    return fillingsCatalog.filter((f) => {
      if (flavorFilter !== 'all' && f.flavorGroup !== flavorFilter) return false
      if (!q) return true
      const hay = [f.label, f.description ?? '', ...f.variants].join(' ').toLowerCase()
      return hay.includes(q)
    })
  }, [fillingsCatalog, flavorFilter, fillingSearch])

  // ---------- переиспользуемые карточки опций ----------

  const OptionCard = ({ option, selected, onSelect }: { option: BuilderOption; selected: boolean; onSelect: () => void }) => (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex min-h-24 flex-col items-start rounded-xl border p-3 text-left transition-all ${
        selected
          ? 'border-primary bg-primary-soft shadow-sm'
          : 'border-border bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md'
      }`}
    >
      {option.emoji && <span className="text-xl" aria-hidden>{option.emoji}</span>}
      <span className="mt-1.5 text-sm font-semibold leading-tight text-foreground">{option.label}</span>
      {option.description && <span className="mt-1 text-xs text-muted-foreground">{option.description}</span>}
      <span className={`mt-2 text-xs font-medium ${selected ? 'text-primary' : 'text-muted-foreground'}`}>
        {option.price > 0 ? `+${formatMoney(option.price)}` : 'без доплаты'}
      </span>
    </button>
  )

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-bold text-foreground">Конструктор тортов и изделий</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Соберите изделие по шагам — оценка подскажет порядок цен, кондитеры предложат финальную.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* ЛЕВАЯ КОЛОНКА: шаги мастера */}
        {/* min-w-0: иначе grid-элемент не сжимается ниже контента
            (9 кнопок степпера) и на мобильных появляется горизонтальный скролл */}
        <div className="min-w-0">
          {/* Прогресс-шаги */}
          <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {steps.map((s, i) => {
              const done = i < stepIndex
              const active = s.id === step.id
              return (
                <div key={s.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => done && setStepIndex(i)}
                    aria-current={active ? 'step' : undefined}
                    className="flex items-center gap-1.5 text-left"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        active
                          ? 'bg-primary text-white'
                          : done
                            ? 'bg-primary-soft text-primary'
                            : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span
                      className={`hidden whitespace-nowrap text-xs font-medium md:block ${
                        active ? 'text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {s.label}
                    </span>
                  </button>
                  {i < steps.length - 1 && <div className="h-px w-4 shrink-0 bg-muted" />}
                </div>
              )
            })}
          </div>

          {/* ШАГ: тип изделия */}
          {step.id === 'type' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Что будем заказывать?</CardTitle>
                <CardDescription>Тип изделия задаёт остальные шаги и порядок цен.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="b-title">Название заявки *</Label>
                  <Input
                    id="b-title"
                    value={config.title}
                    onChange={(e) => update({ title: e.target.value })}
                    placeholder="Торт на день рождения мамы"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {BUILDER_PRODUCT_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => pickProductType(t.id)}
                      aria-pressed={config.productType === t.id}
                      className={`flex min-h-28 flex-col items-center justify-center rounded-xl border p-3 text-center transition-all ${
                        config.productType === t.id
                          ? 'border-primary bg-primary-soft shadow-sm'
                          : 'border-border bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md'
                      }`}
                    >
                      <span className="text-2xl" aria-hidden>{t.emoji}</span>
                      <span className="mt-1.5 text-sm font-semibold text-foreground">{t.label}</span>
                      <span className="mt-0.5 text-xs text-muted-foreground">
                        от {formatMoney(t.priceBase)} / {t.unit === 'SERVINGS' ? 'изделие' : 'шт'}
                      </span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ШАГ: повод */}
          {step.id === 'occasion' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Для какого события?</CardTitle>
                <CardDescription>Повод и дата — кондитер учтёт их в дизайне и сроках.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {BUILDER_OCCASIONS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => update({ occasionId: config.occasionId === o.id ? '' : o.id })}
                      aria-pressed={config.occasionId === o.id}
                      className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                        config.occasionId === o.id
                          ? 'border-primary bg-primary-soft font-medium text-primary'
                          : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                      }`}
                    >
                      {o.emoji} {o.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="b-date" className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-primary" aria-hidden /> Дата события
                    </Label>
                    <Input
                      id="b-date"
                      type="date"
                      value={config.eventDate}
                      onChange={(e) => update({ eventDate: e.target.value })}
                    />
                  </div>
                  {pt.unit === 'SERVINGS' ? (
                    <div className="space-y-2">
                      <Label htmlFor="b-guests">Порций (гостей)</Label>
                      <Input
                        id="b-guests"
                        type="number"
                        min={pt.minServings}
                        max={pt.maxServings}
                        value={config.guests ?? ''}
                        onChange={(e) => update({ guests: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                      <p className="text-xs text-muted-foreground">
                        Доплата за каждую порцию сверх {pt.minServings} — 180 ₽
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="b-quantity">Количество, шт</Label>
                      <Input
                        id="b-quantity"
                        type="number"
                        min={pt.minQuantity}
                        max={pt.maxQuantity}
                        value={config.quantity ?? ''}
                        onChange={(e) => update({ quantity: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                      <p className="text-xs text-muted-foreground">
                        Цена за штуку × количество ({formatMoney(pt.priceBase)} / шт)
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ШАГ: основа */}
          {step.id === 'base' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Основа</CardTitle>
                <CardDescription>База изделия — бисквит, медовик, чизкейк…</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {BUILDER_BASES.filter((b) => pt.applicableBases.includes(b.id)).map((b) => (
                    <OptionCard
                      key={b.id}
                      option={b}
                      selected={config.baseId === b.id}
                      onSelect={() => update({ baseId: config.baseId === b.id ? '' : b.id })}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ШАГ: форма и ярусы — подсказки кондитеру, в цену не входят (§6 шаг 2.5) */}
          {step.id === 'form' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Форма и ярусы</CardTitle>
                <CardDescription>
                  Это техзадание для кондитера и не входит в оценку — итоговую стоимость назовёт мастер.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {pt.hasShape && (
                  <div className="space-y-2">
                    <Label>Форма</Label>
                    <div className="flex flex-wrap gap-2">
                      {BUILDER_SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => update({ shapeId: config.shapeId === s.id ? '' : s.id })}
                          aria-pressed={config.shapeId === s.id}
                          className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                            config.shapeId === s.id
                              ? 'border-primary bg-primary-soft font-medium text-primary'
                              : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                          }`}
                        >
                          {s.emoji} {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {pt.hasTiers && (
                  <div className="space-y-2">
                    <Label>Ярусы</Label>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {BUILDER_TIERS.map((t) => (
                        <button
                          key={t.tiers}
                          type="button"
                          onClick={() => update({ tiers: config.tiers === t.tiers ? null : t.tiers })}
                          aria-pressed={config.tiers === t.tiers}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            config.tiers === t.tiers
                              ? 'border-primary bg-primary-soft shadow-sm'
                              : 'border-border bg-card hover:border-primary/40'
                          }`}
                        >
                          <span className="block text-sm font-semibold text-foreground">{t.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{t.hint}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ШАГ: начинка (каталог из БД: 45+ видов, поиск + фильтр) */}
          {step.id === 'filling' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Начинка</CardTitle>
                <CardDescription>
                  Каталог начинок платформы: {fillingsCatalog.length} {pluralFillings(fillingsCatalog.length)}. Фильтр по группе вкуса и поиск — доплата указана на карточке.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    type="search"
                    value={fillingSearch}
                    onChange={(e) => setFillingSearch(e.target.value)}
                    placeholder="Поиск по начинке: вишня, карамель, тирамису…"
                    aria-label="Поиск начинки"
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFlavorFilter('all')}
                    aria-pressed={flavorFilter === 'all'}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      flavorFilter === 'all'
                        ? 'border-primary bg-primary-soft font-medium text-primary'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Все вкусы
                  </button>
                  {BUILDER_FLAVOR_GROUPS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setFlavorFilter(g.id)}
                      aria-pressed={flavorFilter === g.id}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        flavorFilter === g.id
                          ? 'border-primary bg-primary-soft font-medium text-primary'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {g.emoji} {g.label}
                    </button>
                  ))}
                </div>
                {filteredFillings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                    Ничего не нашлось. Попробуйте другой запрос или выберите группу вкуса — подходящую начинку можно описать в заявке кондитеру.
                  </p>
                ) : (
                  <div className="max-h-96 overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {filteredFillings.map((f) => {
                      const variantsHint =
                        f.variants.length > 0 ? `Варианты: ${f.variants.join(' / ')}` : (f.description ?? undefined)
                      const selected = config.fillingId === f.id
                      return (
                        <div key={f.id} className="relative">
                          <button
                            type="button"
                            onClick={() => update({ fillingId: selected ? '' : f.id })}
                            aria-pressed={selected}
                            className={`flex min-h-24 w-full flex-col items-start rounded-xl border p-3 pr-9 text-left transition-all ${
                              selected
                                ? 'border-primary bg-primary-soft shadow-sm'
                                : 'border-border bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md'
                            }`}
                          >
                            <span
                              className="h-6 w-6 rounded-full border border-border"
                              style={{ backgroundColor: f.colorCode }}
                              aria-label={`Цвет начинки: ${f.label}`}
                            />
                            <span className="mt-1.5 text-sm font-semibold leading-tight text-foreground">{f.label}</span>
                            {variantsHint && (
                              <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{variantsHint}</span>
                            )}
                            <span className={`mt-2 text-xs font-medium ${selected ? 'text-primary' : 'text-muted-foreground'}`}>
                              {f.price > 0 ? `+${formatMoney(f.price)}` : 'без доплаты'}
                            </span>
                          </button>
                          {f.composition && (
                            <button
                              type="button"
                              onClick={() => openTechCard(f)}
                              aria-label={`Производственная карта: ${f.label}`}
                              title="Производственная карта"
                              className="absolute right-1.5 top-1.5 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                            >
                              <FileText className="h-4 w-4" aria-hidden />
                            </button>
                          )}
                        </div>
                      )
                    })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Диалог: производственная карта начинки («Начинки.xlsx») */}
          <Dialog open={techCard.filling !== null} onOpenChange={(open) => { if (!open) setTechCard({ filling: null, loading: false, card: null }) }}>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-foreground">
                  <ClipboardList className="h-5 w-5 text-primary" aria-hidden />
                  {techCard.filling?.label ?? 'Начинка'}
                </DialogTitle>
                <DialogDescription>Производственная карта: состав и технология приготовления</DialogDescription>
              </DialogHeader>
              {techCard.loading ? (
                <div className="space-y-3 py-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : (
                <div className="space-y-4 text-sm">
                  {techCard.card?.intro && (
                    <p className="rounded-lg bg-muted/50 p-3 text-xs italic text-muted-foreground">{techCard.card.intro}</p>
                  )}
                  {techCard.filling?.composition && (
                    <div>
                      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Состав</h4>
                      <p className="text-foreground">{techCard.filling.composition}</p>
                    </div>
                  )}
                  {techCard.card && techCard.card.components.length > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Рецептура {techCard.card.cardTitle ? `(${techCard.card.cardTitle.replace(/^Производственная карта\s*\(?/, '').replace(/\)$/, '')})` : ''}
                      </h4>
                      <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                        {techCard.card.components.map((c, ci) => (
                          <div key={ci}>
                            {c.title && <p className="font-medium text-foreground">{c.title}</p>}
                            {c.lines.map((line, li) => (
                              <p key={li} className="text-xs leading-relaxed text-muted-foreground">{line}</p>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(techCard.card?.steps.length ?? 0) > 0 && (
                    <div>
                      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Технологический процесс</h4>
                      <ol className="space-y-1.5">
                        {techCard.card!.steps.map((s, si) => (
                          <li key={si} className="flex gap-2 text-foreground">
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[10px] font-bold text-primary">
                              {si + 1}
                            </span>
                            <span className="text-xs leading-relaxed">{s.replace(/^\d+\.\s*/, '')}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {!techCard.loading && !techCard.card && techCard.filling?.technology && (
                    <div>
                      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Технология</h4>
                      <p className="text-xs leading-relaxed text-foreground">{techCard.filling.technology}</p>
                    </div>
                  )}
                  {!techCard.loading && !techCard.card && !techCard.filling?.technology && techCard.filling?.composition && (
                    <p className="text-xs text-muted-foreground">Полная карта для этой позиции пока не заполнена.</p>
                  )}
                </div>
              )}
            </DialogContent>
          </Dialog>

          {/* ШАГ: покрытие */}
          {step.id === 'coating' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Покрытие</CardTitle>
                <CardDescription>Чем «одеть» изделие снаружи.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {BUILDER_COATINGS.map((c) => (
                    <OptionCard
                      key={c.id}
                      option={c}
                      selected={config.coatingId === c.id}
                      onSelect={() => update({ coatingId: config.coatingId === c.id ? '' : c.id })}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ШАГ: декор, диета и пожелания */}
          {step.id === 'extras' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Декор и пожелания</CardTitle>
                <CardDescription>Можно выбрать несколько элементов из каталога и добавить свои.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label>Декор из каталога (доплата за элемент)</Label>
                  <div className="flex flex-wrap gap-2">
                    {BUILDER_DECORATIONS.map((d) => {
                      const selected = config.decorationIds.includes(d.id)
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            update({ decorationIds: toggleInList(config.decorationIds, d.id, 10, 'Не более 10 элементов декора') })
                          }
                          aria-pressed={selected}
                          className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                            selected
                              ? 'border-primary bg-primary-soft font-medium text-primary'
                              : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                          }`}
                        >
                          {d.emoji} {d.label} {d.price > 0 && <span className="text-xs">+{formatMoney(d.price)}</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Свой декор ({config.customDecor.length}/5)</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (config.customDecor.length >= 5) return
                        update({ customDecor: [...config.customDecor, { name: '', position: '' }] })
                      }}
                      disabled={config.customDecor.length >= 5}
                    >
                      + Добавить пожелание
                    </Button>
                  </div>
                  {config.customDecor.length === 0 && (
                    <p className="text-sm text-muted-foreground">Свои пожелания не добавлены — можно оставить как есть.</p>
                  )}
                  {config.customDecor.map((d, i) => (
                    <div key={i} className="grid grid-cols-1 gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_auto]">
                      <Input
                        value={d.name}
                        onChange={(e) =>
                          update({
                            customDecor: config.customDecor.map((item, idx) => (idx === i ? { ...item, name: e.target.value } : item)),
                          })
                        }
                        placeholder="Декор (фото-печать, сухоцветы…)"
                      />
                      <Input
                        value={d.position}
                        onChange={(e) =>
                          update({
                            customDecor: config.customDecor.map((item, idx) => (idx === i ? { ...item, position: e.target.value } : item)),
                          })
                        }
                        placeholder="Положение (сверху, сбоку…)"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => update({ customDecor: config.customDecor.filter((_, idx) => idx !== i) })}
                        className="text-destructive hover:text-destructive"
                      >
                        Удалить
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <Label>Ограничения питания</Label>
                  <div className="flex flex-wrap gap-2">
                    {BUILDER_DIETARY.map((d) => {
                      const selected = config.dietaryIds.includes(d.id)
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            update({ dietaryIds: toggleInList(config.dietaryIds, d.id, 6, 'Не более 6 ограничений') })
                          }
                          aria-pressed={selected}
                          className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                            selected
                              ? 'border-primary bg-primary-soft font-medium text-primary'
                              : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                          }`
                        }
                        >
                          {d.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="b-palette">Палитра цветов</Label>
                    <Input
                      id="b-palette"
                      value={config.palette}
                      onChange={(e) => update({ palette: e.target.value })}
                      placeholder="пудрово-розовый, белый…"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="b-allergies">Другие аллергии</Label>
                    <Input
                      id="b-allergies"
                      value={config.allergies}
                      onChange={(e) => update({ allergies: e.target.value })}
                      placeholder="мёд, кокос…"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="b-inscription">Надпись на изделии</Label>
                    <Input
                      id="b-inscription"
                      value={config.inscription}
                      onChange={(e) => update({ inscription: e.target.value })}
                      placeholder="С днём рождения, Анна!"
                      maxLength={100}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ШАГ: доставка */}
          {step.id === 'delivery' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">Бюджет и доставка</CardTitle>
                <CardDescription>Бюджет — ориентир, кондитер предложит точную цену.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="b-budget-min">Бюджет от, ₽</Label>
                    <Input
                      id="b-budget-min"
                      type="number"
                      min={0}
                      value={config.budgetMin}
                      onChange={(e) => update({ budgetMin: e.target.value })}
                      placeholder="3000"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="b-budget-max">Бюджет до, ₽</Label>
                    <Input
                      id="b-budget-max"
                      type="number"
                      min={0}
                      value={config.budgetMax}
                      onChange={(e) => update({ budgetMax: e.target.value })}
                      placeholder="6000"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="b-city" className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-primary" aria-hidden /> Город *
                  </Label>
                  <Input
                    id="b-city"
                    value={config.city}
                    onChange={(e) => update({ city: e.target.value })}
                    placeholder="Москва"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Способ получения</Label>
                  <RadioGroup
                    value={config.deliveryType}
                    onValueChange={(v) => update({ deliveryType: v as 'DELIVERY' | 'PICKUP' })}
                    className="flex flex-col gap-2 sm:flex-row sm:gap-6"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="DELIVERY" id="b-delivery" />
                      <Label htmlFor="b-delivery" className="font-normal">Доставка</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="PICKUP" id="b-pickup" />
                      <Label htmlFor="b-pickup" className="font-normal">Самовывоз</Label>
                    </div>
                  </RadioGroup>
                </div>
                {config.deliveryType === 'DELIVERY' && (
                  <div className="space-y-2">
                    <Label htmlFor="b-address">Адрес доставки *</Label>
                    <Input
                      id="b-address"
                      value={config.address}
                      onChange={(e) => update({ address: e.target.value })}
                      placeholder="ул. Садовая, 1, кв. 2"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ШАГ: кондитеры */}
          {step.id === 'masters' && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-foreground">
                  <Users className="h-5 w-5 text-primary" aria-hidden /> Кому отправить заявку
                </CardTitle>
                <CardDescription>До 5 кондитеров получат заявку и ответят предложениями с ценой.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="b-comment">Комментарий</Label>
                  <Textarea
                    id="b-comment"
                    value={config.comment}
                    onChange={(e) => update({ comment: e.target.value })}
                    placeholder="Любые детали: стиль, референсы, пожелания…"
                    rows={3}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Кондитеры ({masterIds.length}/5 выбрано)</Label>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Checkbox
                      checked={autoAll}
                      onCheckedChange={(v) => {
                        setAutoAll(v === true)
                        if (v === true) setMasterIds([])
                      }}
                    />
                    Отправить всем подходящим автоматически
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Если ничего не выбирать — заявка уйдёт топ-5 проверенным кондитерам города.
                  </p>
                  {mastersLoading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-12 w-full rounded-md" />
                      ))}
                    </div>
                  ) : (
                    <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                      {sortedMasters.length === 0 && (
                        <p className="p-2 text-sm text-muted-foreground">Список кондитеров пуст.</p>
                      )}
                      {sortedMasters.map((m) => {
                        const checked = masterIds.includes(m.id)
                        const p = m.profile
                        return (
                          <label
                            key={m.id}
                            className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-muted/50"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleMaster(m.id)}
                              disabled={!checked && masterIds.length >= 5}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {p?.displayName ?? m.name}
                                </span>
                                {p?.verified && (
                                  <Badge variant="secondary" className="bg-primary-soft text-primary">
                                    Проверен
                                  </Badge>
                                )}
                                {p?.city && (
                                  <span className="ml-auto hidden text-xs text-muted-foreground sm:block">{p.city}</span>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                ★ {formatRating(p?.ratingAvg ?? 0)} ({p?.ratingCount ?? 0})
                              </div>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Инлайн-авторизация по итогам сборки (форма заявки сохранена) */}
          {needsAuth && (
            <Card className="mt-5 border-primary/40">
              <CardHeader>
                <CardTitle className="text-foreground">
                  {authMode === 'login' ? 'Вход — заявка уже готова' : 'Регистрация — заявка уже готова'}
                </CardTitle>
                <CardDescription>
                  Все поля заявки сохранены. {authMode === 'login' ? 'Войдите' : 'Создайте аккаунт'} — и заявка уйдёт кондитерам автоматически.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {authMode === 'register' && (
                  <div className="space-y-2">
                    <Label htmlFor="ba-name">Имя *</Label>
                    <Input
                      id="ba-name"
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                      placeholder="Иван Иванов"
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="ba-email">Email *</Label>
                  <Input
                    id="ba-email"
                    type="email"
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                    placeholder="you@example.ru"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ba-password">Пароль {authMode === 'register' ? '(не менее 8 символов) *' : '*'}</Label>
                  <Input
                    id="ba-password"
                    type="password"
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    placeholder="••••••••"
                  />
                </div>
                <Button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void doInlineAuth()}
                  className="h-11 w-full bg-primary hover:bg-primary-hover"
                >
                  {authLoading
                    ? 'Подтверждаем…'
                    : authMode === 'login'
                      ? 'Войти и отправить заявку'
                      : 'Зарегистрироваться и отправить заявку'}
                </Button>
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                  className="w-full text-center text-sm text-primary hover:underline"
                >
                  {authMode === 'login' ? 'Нет аккаунта? Создать за минуту' : 'Уже есть аккаунт? Войти'}
                </button>
                {!user && (
                  <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    <p className="font-medium">Демо-аккаунты — вход в один клик:</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {[
                        { label: 'Покупатель', email: 'buyer@conditera.ru', password: 'buyer12345' },
                        { label: 'Кондитер', email: 'anna@conditera.ru', password: 'conditera123' },
                      ].map((acc) => (
                        <button
                          key={acc.email}
                          type="button"
                          disabled={authLoading}
                          onClick={() => {
                            setAuthMode('login')
                            void doInlineAuth(acc.email, acc.password)
                          }}
                          className="rounded-lg border bg-card px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-50"
                        >
                          {acc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Навигация */}
          <div className="mt-5 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={prevStep}
              disabled={stepIndex === 0}
              className="h-11"
            >
              Назад
            </Button>
            {step.id !== 'masters' ? (
              <Button type="button" onClick={nextStep} className="h-11 bg-primary hover:bg-primary-hover">
                Далее
              </Button>
            ) : !needsAuth ? (
              <Button
                type="button"
                onClick={submit}
                disabled={sending}
                className="h-11 flex-1 bg-primary hover:bg-primary-hover sm:flex-none sm:px-8"
              >
                {sending ? 'Отправляем…' : user ? 'Отправить заявку' : 'Отправить заявку — вход в один шаг'}
              </Button>
            ) : null}
          </div>

          <p className="mt-6 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            Заявка — структурированное пожелание. Оценка в панели справа — ориентир по прайсу конструктора;
            финальный дизайн и цену кондитер предложит в ответ на заявку.
          </p>
        </div>

        {/* ПРАВАЯ КОЛОНКА: «Ваш заказ» (sticky) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wide text-foreground">Ваш заказ</h2>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={undo} disabled={hist.past.length === 0} aria-label="Отменить последнее действие">
                  <Undo2 className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={redo} disabled={hist.future.length === 0} aria-label="Повторить отменённое действие">
                  <Redo2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <p className="mt-2 text-sm font-medium leading-snug text-foreground">
              {describeBuilderConfig({
                productType: config.productType,
                base: config.baseId || null,
                filling: config.fillingId || null,
                coating: config.coatingId || null,
                fillingsCatalog,
                decorationIds: config.decorationIds,
                customDecorations: config.customDecor.map((d) => d.name),
                servings: config.guests,
                quantity: config.quantity,
              })}
            </p>

            <dl className="mt-3 space-y-1.5 text-sm">
              <SummaryRow label="Тип" value={pt.label} />
              {config.occasionId && (
                <SummaryRow label="Повод" value={BUILDER_OCCASIONS.find((o) => o.id === config.occasionId)?.label ?? ''} />
              )}
              {config.baseId && <SummaryRow label="Основа" value={BUILDER_BASES.find((b) => b.id === config.baseId)?.label ?? ''} />}
              {config.fillingId && (
                <SummaryRow
                  label="Начинка"
                  value={fillingsCatalog.find((f) => f.id === config.fillingId)?.label ?? getBuilderFilling(config.fillingId)?.label ?? ''}
                />
              )}
              {config.coatingId && <SummaryRow label="Покрытие" value={getBuilderCoating(config.coatingId)?.label ?? ''} />}
              {config.decorationIds.length > 0 && (
                <SummaryRow
                  label="Декор"
                  value={config.decorationIds.map((id) => BUILDER_DECORATIONS.find((d) => d.id === id)?.label).filter(Boolean).join(', ')}
                />
              )}
              {config.dietaryIds.length > 0 && (
                <SummaryRow
                  label="Ограничения"
                  value={config.dietaryIds.map((id) => BUILDER_DIETARY.find((d) => d.id === id)?.label).filter(Boolean).join(', ')}
                />
              )}
              {pt.hasTiers && config.tiers != null && <SummaryRow label="Ярусы" value={String(config.tiers)} />}
              {pt.hasShape && config.shapeId && (
                <SummaryRow label="Форма" value={BUILDER_SHAPES.find((s) => s.id === config.shapeId)?.label ?? ''} />
              )}
              {config.city.trim() && <SummaryRow label="Город" value={config.city.trim()} />}
            </dl>

            <div className="mt-4 rounded-xl bg-primary-soft p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Предварительная оценка</p>
              <p className="mt-1 text-xl font-bold text-primary">
                {estimate != null ? formatMoney(estimate) : '—'}
              </p>
              <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                <Sparkles className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                Финальную цену предложат кондитеры в ответах на заявку.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right text-xs font-medium text-foreground">{value}</dd>
    </div>
  )
}
