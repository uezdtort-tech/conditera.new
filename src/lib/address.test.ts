import { describe, it, expect } from 'vitest'
import { sanitizeStructuredAddress, structuredAddressSchema } from './address'

describe('sanitizeStructuredAddress (переход строка → структура)', () => {
  it('валидный адрес с ФИАС принимается', () => {
    const a = sanitizeStructuredAddress({
      value: 'Москва, ул. Тверская, д. 10, кв. 5',
      city: 'Москва',
      street: 'ул. Тверская',
      house: '10',
      fias: '0c1a5b1e-1d54-4a4e-9e2c-9f0e5f4f7f3a',
    })
    expect(a?.city).toBe('Москва')
    expect(a?.house).toBe('10')
  })
  it('строка и город — минимум для записи', () => {
    expect(sanitizeStructuredAddress({ value: 'Калуга, ул. Ленина, 3', city: 'Калуга' })?.value).toContain('Калуга')
  })
  it('лишние ключи отклоняются (strict)', () => {
    expect(sanitizeStructuredAddress({ value: 'Москва, Тверская 1', city: 'Москва', zip: '123' })).toBeNull()
  })
  it('битый ФИАС и короткие значения отклоняются', () => {
    expect(sanitizeStructuredAddress({ value: 'Москва, Тверская 1', city: 'Москва', fias: '!!!' })).toBeNull()
    expect(sanitizeStructuredAddress({ value: 'ул. 1', city: 'М' })).toBeNull()
    expect(sanitizeStructuredAddress(null)).toBeNull()
    expect(sanitizeStructuredAddress('строка')).toBeNull()
  })
  it('схема нормализует пробелы', () => {
    const parsed = structuredAddressSchema.safeParse({ value: '  Москва, Тверская 10  ', city: ' Москва ' })
    expect(parsed.success).toBe(true)
  })
})
