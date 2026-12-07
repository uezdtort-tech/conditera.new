import { describe, it, expect } from 'vitest'
import {
  isValidInn,
  fallbackAddressSuggestions,
  fallbackPartySuggestions,
  fallbackBankSuggestions,
  checkDadataRateLimit,
  resetDadataRateLimit,
  dadataMode,
  normalizeParty,
  normalizeBank,
} from './dadata'

describe('isValidInn (контрольное число)', () => {
  it('реальный ИНН Сбербанка 7707083893 валиден', () => {
    expect(isValidInn('7707083893')).toBe(true)
  })
  it('битый контрольный ИНН 7707083894 невалиден', () => {
    expect(isValidInn('7707083894')).toBe(false)
  })
  it('12-значный ИНН: контроль по двум разрядам', () => {
    // известный валидный 12-значный ИНН физлица
    expect(isValidInn('500100732259')).toBe(true)
    expect(isValidInn('500100732250')).toBe(false)
  })
  it('мусор и неверная длина → false', () => {
    expect(isValidInn('abc')).toBe(false)
    expect(isValidInn('123')).toBe(false)
    expect(isValidInn('1234567890123')).toBe(false)
  })
})

describe('fallbackAddressSuggestions', () => {
  it('«Тверская 1» в Москве находит адрес с городом', () => {
    const hits = fallbackAddressSuggestions('Тверская 1', 'Москва')
    expect(hits.length).toBeGreaterThanOrEqual(1)
    expect(hits[0].city).toBe('Москва')
    expect(hits[0].value.toLowerCase()).toContain('тверская')
  })
  it('фильтр по городу исключает чужие города', () => {
    const hits = fallbackAddressSuggestions('Невский', 'Москва')
    expect(hits).toEqual([])
  })
  it('без совпадений — пусто', () => {
    expect(fallbackAddressSuggestions('Космодром Байконур')).toEqual([])
  })
})

describe('fallbackPartySuggestions', () => {
  it('валидный известный ИНН → контрагент ООО «Действующая»', () => {
    const hits = fallbackPartySuggestions('7707083893')
    expect(hits.length).toBe(1)
    expect(hits[0].legalFormShort).toBe('ООО')
    expect(hits[0].statusLabel).toBe('Действующая')
    expect(hits[0].inn).toBe('7707083893')
  })
  it('битый контрольный ИНН → пусто', () => {
    expect(fallbackPartySuggestions('7707083894')).toEqual([])
  })
  it('валидный неизвестный ИНН → пусто (честный каталог)', () => {
    expect(fallbackPartySuggestions('7710834711')).toEqual([])
  })
})

describe('normalizeParty (живой ответ DaData)', () => {
  it('LEGAL active → ООО «Действующая»', () => {
    const p = normalizeParty({ value: 'Сбербанк', data: { type: 'LEGAL', inn: '7707083893', state: { status: 'active' }, name_short: 'Сбербанк' } })
    expect(p.legalFormShort).toBe('ООО')
    expect(p.statusLabel).toBe('Действующая')
  })
  it('INDIVIDUAL → ИП', () => {
    const p = normalizeParty({ value: 'Иванов И.И.', data: { type: 'INDIVIDUAL', inn: '1234', state: { status: 'active' } } })
    expect(p.legalFormShort).toBe('ИП')
  })
})

describe('fallbackBankSuggestions / normalizeBank', () => {
  it('БИК 044525225 найден', () => {
    const hits = fallbackBankSuggestions('044525225')
    expect(hits[0].bic).toBe('044525225')
  })
  it('не-БИК → пусто', () => {
    expect(fallbackBankSuggestions('12345')).toEqual([])
    expect(fallbackBankSuggestions('044525226')).toEqual([])
  })
  it('normalizeBank: city из адреса', () => {
    const b = normalizeBank({ value: 'Сбербанк', data: { bic: '044525225', name_short: 'Сбербанк', address: 'г Москва, ул Вавилова, д 19' } })
    expect(b.city).toBe('г Москва')
  })
})

describe('checkDadataRateLimit (30/мин per-user)', () => {
  const user = 'rate-test-user'
  it('первые 30 проходят, 31-й — отказ', () => {
    resetDadataRateLimit(user)
    const base = Date.now()
    for (let i = 0; i < 30; i++) {
      expect(checkDadataRateLimit(user, base + i * 100)).toBe(true)
    }
    expect(checkDadataRateLimit(user, base + 3100)).toBe(false)
  })
  it('окно скользящее: через минуту снова доступно', () => {
    resetDadataRateLimit(user)
    const base = Date.now()
    for (let i = 0; i < 30; i++) checkDadataRateLimit(user, base + i * 100)
    expect(checkDadataRateLimit(user, base + 3100)).toBe(false)
    expect(checkDadataRateLimit(user, base + 61_000)).toBe(true)
  })
  it('лимит у каждого пользователя свой', () => {
    resetDadataRateLimit('u-a')
    resetDadataRateLimit('u-b')
    const base = Date.now()
    for (let i = 0; i < 30; i++) checkDadataRateLimit('u-a', base)
    expect(checkDadataRateLimit('u-a', base + 1)).toBe(false)
    expect(checkDadataRateLimit('u-b', base + 1)).toBe(true)
  })
})

describe('dadataMode', () => {
  it('без ключа — fallback', () => {
    expect(dadataMode({})).toBe('fallback')
    expect(dadataMode({ DADATA_API_KEY: '' })).toBe('fallback')
  })
  it('с ключом — live', () => {
    expect(dadataMode({ DADATA_API_KEY: 'k' })).toBe('live')
  })
})
