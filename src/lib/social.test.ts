import { describe, it, expect } from 'vitest'
import { canTransition, parseChannels, parseExternalUrls } from './social'

describe('машина статусов SocialPost', () => {
  it('конвейер владельца: ON_REVIEW → APPROVED → PUBLISHED', () => {
    expect(canTransition('ON_REVIEW', 'APPROVED')).toBe(true)
    expect(canTransition('APPROVED', 'PUBLISHED')).toBe(true)
  })

  it('отклонение и доработка: ON_REVIEW → REJECTED → ON_REVIEW', () => {
    expect(canTransition('ON_REVIEW', 'REJECTED')).toBe(true)
    expect(canTransition('REJECTED', 'ON_REVIEW')).toBe(true)
  })

  it('отложенная публикация: APPROVED → SCHEDULED → PUBLISHED', () => {
    expect(canTransition('APPROVED', 'SCHEDULED')).toBe(true)
    expect(canTransition('SCHEDULED', 'PUBLISHED')).toBe(true)
  })

  it('запрещает публикацию несогласованной карточки', () => {
    expect(canTransition('ON_REVIEW', 'PUBLISHED')).toBe(false)
    expect(canTransition('REJECTED', 'PUBLISHED')).toBe(false)
    expect(canTransition('DRAFT', 'APPROVED')).toBe(false)
  })

  it('PUBLISHED — терминальный статус', () => {
    expect(canTransition('PUBLISHED', 'APPROVED')).toBe(false)
    expect(canTransition('PUBLISHED', 'ON_REVIEW')).toBe(false)
  })

  it('возврат согласуемой карточки на доработку возможен', () => {
    expect(canTransition('APPROVED', 'ON_REVIEW')).toBe(true)
  })
})

describe('parseChannels', () => {
  it('парсит JSON-массив каналов', () => {
    expect(parseChannels('["VK","TELEGRAM"]')).toEqual(['VK', 'TELEGRAM'])
  })
  it('отфильтровывает неизвестные каналы', () => {
    expect(parseChannels('["VK","INSTAGRAM"]')).toEqual(['VK'])
  })
  it('устойчив к мусору', () => {
    expect(parseChannels('not json')).toEqual([])
    expect(parseChannels('{"a":1}')).toEqual([])
    expect(parseChannels(null)).toEqual([])
  })
})

describe('parseExternalUrls', () => {
  it('парсит словарь ссылок', () => {
    expect(parseExternalUrls('{"VK":"https://vk.com/wall1_1"}')).toEqual({ VK: 'https://vk.com/wall1_1' })
  })
  it('null и мусор → пустой словарь', () => {
    expect(parseExternalUrls(null)).toEqual({})
    expect(parseExternalUrls('[]')).toEqual({})
  })
})
