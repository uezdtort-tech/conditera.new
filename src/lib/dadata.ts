// DaData-подсказки (волна 8): адрес, контрагент по ИНН, банк по БИК.
// Ключи .env (DADATA_API_KEY / DADATA_SECRET_KEY) → живой API DaData.
// Без ключей — локальный fallback-каталог для dev/тестов: настоящая проверка
// контрольного числа ИНН + небольшой справочник известных контрагентов/БИКов.
// Повсюду одинаковая форма ответа: { suggestions: [...] }.

import { createHash, randomBytes } from 'crypto'

export type DadataMode = 'live' | 'fallback'

export function dadataMode(env: Record<string, string | undefined> = process.env): DadataMode {
  return env.DADATA_API_KEY && env.DADATA_API_KEY.trim() ? 'live' : 'fallback'
}

// ---------- нормализация живого ответа DaData ----------

interface DadataRawSuggestion {
  value?: string
  data?: Record<string, unknown>
}

function pickString(obj: Record<string, unknown> | undefined, key: string): string | undefined {
  const v = obj?.[key]
  return typeof v === 'string' ? v : undefined
}

export function normalizeAddress(raw: DadataRawSuggestion): { value: string; city: string; street: string; house: string; fias?: string } {
  const d = raw.data ?? {}
  const city = pickString(d, 'city') ?? pickString(d, 'settlement') ?? ''
  const street = pickString(d, 'street') ?? pickString(d, 'street_with_type') ?? ''
  const house = pickString(d, 'house') ?? pickString(d, 'house_type') ?? ''
  return {
    value: raw.value ?? [city, street, house].filter(Boolean).join(', '),
    city,
    street,
    house,
    fias: pickString(d, 'fias_id'),
  }
}

export function normalizeParty(raw: DadataRawSuggestion): { inn: string; name: string; legalFormShort: string; statusLabel: string; address?: string } {
  const d = raw.data ?? {}
  const type = pickString(d, 'type') ?? 'LEGAL'
  const legalFormShort = type === 'INDIVIDUAL' ? 'ИП' : 'ООО'
  const state = (d.state as Record<string, unknown> | undefined) ?? {}
  const statusLabel = pickString(state, 'status') === 'liquidated' ? 'Ликвидирована' : 'Действующая'
  const name = pickString(d, 'name_short') ?? pickString(d, 'name_full') ?? pickString(d, 'name') ?? (raw.value ?? '')
  return {
    inn: pickString(d, 'inn') ?? '',
    name,
    legalFormShort,
    statusLabel,
    address: pickString(d, 'address_value') ?? pickString(d, 'address'),
  }
}

export function normalizeBank(raw: DadataRawSuggestion): { bic: string; name: string; corrAccount?: string; city?: string } {
  const d = raw.data ?? {}
  const address = pickString(d, 'address') ?? ''
  return {
    bic: pickString(d, 'bic') ?? '',
    name: pickString(d, 'name_short') ?? pickString(d, 'payment_name') ?? (raw.value ?? ''),
    corrAccount: pickString(d, 'correspondent_account'),
    city: address ? address.split(', ')[0] : undefined,
  }
}

// ---------- живой вызов DaData ----------

const SUGGEST_URL = 'https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest'

async function liveSuggest(resource: 'address' | 'party' | 'bank', query: string, count: number): Promise<Array<Record<string, unknown>>> {
  const apiKey = process.env.DADATA_API_KEY as string
  const secret = process.env.DADATA_SECRET_KEY as string
  const res = await fetch(`${SUGGEST_URL}/${resource}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Token ${apiKey}`,
      'X-Secret': secret ?? '',
    },
    body: JSON.stringify({ query, count }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`DaData ${res.status}`)
  const json = (await res.json()) as { suggestions?: Array<Record<string, unknown>> }
  return json.suggestions ?? []
}

// ---------- проверка ИНН (настоящий алгоритм контрольных цифр) ----------

// Веса контрольных разрядов ИНН
const INN10_WEIGHTS = [2, 4, 10, 3, 5, 9, 4, 6, 8]
const INN12_WEIGHTS_1 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8]
const INN12_WEIGHTS_2 = [2, 4, 10, 3, 5, 9, 4, 6, 8]

function innControlDigit(digits: string, weights: number[]): number {
  let sum = 0
  for (let i = 0; i < weights.length; i++) sum += weights[i] * Number(digits[i])
  return sum % 11 % 10
}

// Проверка ИНН: 10 или 12 цифр + контрольное число. Неизвестный формат → false.
export function isValidInn(inn: string): boolean {
  const digits = inn.replace(/\D/g, '')
  if (digits.length === 10) {
    return innControlDigit(digits, INN10_WEIGHTS) === Number(digits[9])
  }
  if (digits.length === 12) {
    return (
      innControlDigit(digits, INN12_WEIGHTS_1) === Number(digits[10]) &&
      innControlDigit(digits, INN12_WEIGHTS_2) === Number(digits[11])
    )
  }
  return false
}

// ---------- локальный fallback-каталог (dev/тесты без ключей) ----------

const FALLBACK_ADDRESSES: Array<{ value: string; city: string; street: string; house: string }> = [
  { value: 'г Москва, ул Тверская, д 1', city: 'Москва', street: 'Тверская', house: '1' },
  { value: 'г Москва, ул Тверская, д 9 стр 2', city: 'Москва', street: 'Тверская', house: '9с2' },
  { value: 'г Москва, ул Тверская, д 15', city: 'Москва', street: 'Тверская', house: '15' },
  { value: 'г Москва, ул Арбат, д 10', city: 'Москва', street: 'Арбат', house: '10' },
  { value: 'г Москва, Ленинский проспект, д 37', city: 'Москва', street: 'Ленинский проспект', house: '37' },
  { value: 'г Москва, Кутузовский проспект, д 24', city: 'Москва', street: 'Кутузовский проспект', house: '24' },
  { value: 'г Москва, Профсоюзная улица, д 42', city: 'Москва', street: 'Профсоюзная', house: '42' },
  { value: 'г Санкт-Петербург, Невский проспект, д 28', city: 'Санкт-Петербург', street: 'Невский проспект', house: '28' },
  { value: 'г Санкт-Петербург, ул Восстания, д 6', city: 'Санкт-Петербург', street: 'Восстания', house: '6' },
  { value: 'г Казань, ул Баумана, д 44', city: 'Казань', street: 'Баумана', house: '44' },
  { value: 'г Нижний Новгород, ул Большая Покровская, д 12', city: 'Нижний Новгород', street: 'Большая Покровская', house: '12' },
  { value: 'г Екатеринбург, ул Малышева, д 51', city: 'Екатеринбург', street: 'Малышева', house: '51' },
  { value: 'г Новосибирск, ул Ленина, д 12', city: 'Новосибирск', street: 'Ленина', house: '12' },
  { value: 'г Москва, ул Пятницкая, д 25 стр 1', city: 'Москва', street: 'Пятницкая', house: '25с1' },
  { value: 'г Москва, Цветной бульвар, д 15 стр 1', city: 'Москва', street: 'Цветной бульвар', house: '15с1' },
]

const FALLBACK_PARTIES: Record<string, { inn: string; name: string; type: 'LEGAL' | 'INDIVIDUAL'; active: boolean; address?: string }> = {
  '7707083893': { inn: '7707083893', name: 'Сбербанк', type: 'LEGAL', active: true, address: 'г Москва, ул Вавилова, д 19' },
  '7707342635': { inn: '7707342635', name: 'Альфа-Банк', type: 'LEGAL', active: true, address: 'г Москва, ул Каланчевская, д 27' },
  '7814462462': { inn: '7814462462', name: 'Астория', type: 'LEGAL', active: true, address: 'г Санкт-Петербург, ул Большая Морская, д 3' },
}

const FALLBACK_BANKS: Record<string, { bic: string; name: string; corrAccount?: string; city?: string }> = {
  '044525225': { bic: '044525225', name: 'Сбербанк', corrAccount: '30101810400000000225', city: 'Москва' },
  '044525593': { bic: '044525593', name: 'Альфа-Банк', corrAccount: '30101810200000000593', city: 'Москва' },
  '044030653': { bic: '044030653', name: 'Промсвязьбанк', corrAccount: '30101810500000000842', city: 'Санкт-Петербург' },
}

function queryTokens(query: string): string[] {
  return query.toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/i).filter((t) => t.length >= 2)
}

// Подсказка адреса: живой API или fallback по подстроке (все токены запроса в адресе)
export function fallbackAddressSuggestions(query: string, city?: string, count = 5): Array<ReturnType<typeof normalizeAddress>> {
  const tokens = queryTokens(query)
  const cityLower = (city ?? '').toLowerCase().trim()
  const hits = FALLBACK_ADDRESSES.filter((a) => {
    const hay = a.value.toLowerCase().replace(/ё/g, 'е')
    const tokensMatch = tokens.every((t) => hay.includes(t))
    const cityMatch = cityLower ? a.city.toLowerCase() === cityLower : true
    return tokensMatch && cityMatch
  })
  return hits.slice(0, count).map((a) =>
    normalizeAddress({ value: a.value, data: { city: a.city, street: a.street, house: a.house } })
  )
}

export function fallbackPartySuggestions(query: string, count = 5): Array<ReturnType<typeof normalizeParty>> {
  const digits = query.replace(/\D/g, '')
  if (!digits || !isValidInn(digits)) return [] // битый контрольный ИНН → пусто
  const known = FALLBACK_PARTIES[digits]
  if (!known) return [] // валидный, но неизвестный каталогу ИНН
  const normalized = normalizeParty({ value: known.name, data: { inn: known.inn, type: known.type, state: { status: known.active ? 'active' : 'liquidated' }, name_short: known.name, address_value: known.address } })
  return [normalized].slice(0, count)
}

export function fallbackBankSuggestions(query: string, count = 5): Array<ReturnType<typeof normalizeBank>> {
  const digits = query.replace(/\D/g, '')
  if (digits.length !== 9 || !digits.startsWith('04')) return [] // БИК всегда 9 цифр с 04
  const known = FALLBACK_BANKS[digits]
  if (!known) return []
  const normalized = normalizeBank({ value: known.name, data: { bic: known.bic, name_short: known.name, correspondent_account: known.corrAccount, address: known.city } })
  return [normalized].slice(0, count)
}

// ---------- фасад: live с деградацией в fallback ----------

export interface AddressSuggestion {
  value: string
  city: string
  street: string
  house: string
  fias?: string
}
export interface PartySuggestion {
  inn: string
  name: string
  legalFormShort: string
  statusLabel: string
  address?: string
}
export interface BankSuggestion {
  bic: string
  name: string
  corrAccount?: string
  city?: string
}

async function suggestWithFallback<T>(
  resource: 'address' | 'party' | 'bank',
  query: string,
  fallback: () => T[],
  normalize: (raw: DadataRawSuggestion) => T,
  count: number
): Promise<T[]> {
  if (dadataMode() === 'live') {
    try {
      return (await liveSuggest(resource, query, count)).map(normalize)
    } catch {
      // сеть/лимиты DaData — деградируем в локальный каталог
      return fallback()
    }
  }
  return fallback()
}

export function suggestAddress(query: string, city?: string, count = 5): Promise<AddressSuggestion[]> {
  return suggestWithFallback('address', query, () => fallbackAddressSuggestions(query, city, count), normalizeAddress, count)
}

export function suggestParty(query: string, count = 5): Promise<PartySuggestion[]> {
  return suggestWithFallback('party', query, () => fallbackPartySuggestions(query, count), normalizeParty, count)
}

export function suggestBank(query: string, count = 5): Promise<BankSuggestion[]> {
  return suggestWithFallback('bank', query, () => fallbackBankSuggestions(query, count), normalizeBank, count)
}

// ---------- лимит подсказок (per-user, 30/мин) ----------

const RATE_LIMIT = 30
const RATE_WINDOW_MS = 60_000

// Скользящее окно в памяти процесса. Для одного инстанса dev/sandbox этого
// достаточно; на проде заменить на Redis/PG-счётчик (TODO миграции наблюдаемости).
const hits = new Map<string, number[]>()

export function checkDadataRateLimit(
  userId: string,
  now: number = Date.now()
): boolean {
  const window = (hits.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  if (window.length >= RATE_LIMIT) {
    hits.set(userId, window)
    return false
  }
  window.push(now)
  hits.set(userId, window)
  return true
}

export function resetDadataRateLimit(userId: string): void {
  hits.delete(userId)
}

// ---------- e-mail-токены (сброс пароля / подтверждение адреса) ----------

export const EMAIL_TOKEN_TTL_MS = 30 * 60_000

export function generateEmailToken(): string {
  return randomBytes(24).toString('hex')
}

export function hashEmailToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
