import { describe, it, expect, afterEach } from 'vitest'
import { parseUpdate, formatNotify, escapeHtml, checkWebhookSecret } from './telegram'

const ORIG = { ...process.env }
afterEach(() => {
  process.env = { ...ORIG }
})

describe('parseUpdate', () => {
  it('команда /start с кодом привязки', () => {
    const u = parseUpdate({ update_id: 7, message: { chat: { id: 42 }, text: '/start A1B2C3' } })
    expect(u).toMatchObject({ updateId: 7, chatId: '42', command: 'start', args: 'A1B2C3' })
  })
  it('обычный текст трактуется как вопрос помощнику', () => {
    const u = parseUpdate({ message: { chat: { id: 42 }, text: 'Как оплатить заказ?' } })
    expect(u?.command).toBe('faq')
    expect(u?.args).toBe('Как оплатить заказ?')
  })
  it('/faq с вопросом', () => {
    const u = parseUpdate({ message: { chat: { id: 'x' }, text: '/faq Что такое эскроу?' } })
    expect(u?.command).toBe('faq')
  })
  it('неизвестная команда → help', () => {
    const u = parseUpdate({ message: { chat: { id: 1 }, text: '/bananas' } })
    expect(u?.command).toBe('help')
  })
  it('сообщение без текста или чата → null', () => {
    expect(parseUpdate({ message: { chat: { id: 1 } } })).toBeNull()
    expect(parseUpdate({})).toBeNull()
  })
})

describe('formatNotify / escapeHtml', () => {
  it('экранирует HTML в тексте уведомления', () => {
    expect(escapeHtml('<b>&</b>')).toBe('&lt;b&gt;&amp;&lt;/b&gt;')
  })
  it('формат уведомления содержит платформу, заголовок и ссылку', () => {
    const text = formatNotify('Новый заказ', 'Проверьте кабинет', '/cabinet')
    expect(text).toContain('<b>Conditera</b>')
    expect(text).toContain('Новый заказ')
    expect(text).toContain('/cabinet')
  })
})

describe('checkWebhookSecret', () => {
  it('закрыт без настроенного секрета', () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = ''
    expect(checkWebhookSecret('anything')).toBe(false)
  })
  it('проверяет совпадение секрета', () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = 's3cret'
    expect(checkWebhookSecret('s3cret')).toBe(true)
    expect(checkWebhookSecret('wrong')).toBe(false)
    expect(checkWebhookSecret(null)).toBe(false)
  })
})
