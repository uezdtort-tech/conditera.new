import { describe, it, expect } from 'vitest'
import { slotsOverlap, validateSlot, bookingConflicts, reservationConflicts } from './booking-slots'
import { computeExecutionState, nextExecutorStatus, canActOnExecutor } from './execution'

const T = (iso: string) => new Date(iso)

describe('slotsOverlap', () => {
  it('пересекающиеся слоты обнаруживаются', () => {
    expect(slotsOverlap(T('2026-01-01T10:00:00Z'), T('2026-01-01T11:30:00Z'), T('2026-01-01T11:00:00Z'), T('2026-01-01T12:00:00Z'))).toBe(true)
  })
  it('смежные слоты (вплотную) не пересекаются', () => {
    expect(slotsOverlap(T('2026-01-01T10:00:00Z'), T('2026-01-01T11:30:00Z'), T('2026-01-01T11:30:00Z'), T('2026-01-01T12:30:00Z'))).toBe(false)
  })
  it('разнесённые слоты не пересекаются', () => {
    expect(slotsOverlap(T('2026-01-01T10:00:00Z'), T('2026-01-01T11:00:00Z'), T('2026-01-01T15:00:00Z'), T('2026-01-01T16:00:00Z'))).toBe(false)
  })
})

describe('validateSlot', () => {
  const now = T('2026-01-01T08:00:00Z')
  it('отклоняет слот в прошлом', () => {
    expect(validateSlot(T('2025-12-31T10:00:00Z'), T('2025-12-31T11:00:00Z'), now)).toMatch(/прошло/)
  })
  it('отклоняет конец раньше начала', () => {
    expect(validateSlot(T('2026-01-02T11:00:00Z'), T('2026-01-02T10:00:00Z'), now)).toMatch(/позже/)
  })
  it('принимает корректный будущий слот', () => {
    expect(validateSlot(T('2026-01-02T10:00:00Z'), T('2026-01-02T11:00:00Z'), now)).toBeNull()
  })
  it('отклоняет мусор', () => {
    expect(validateSlot(new Date('nope'), T('2026-01-02T11:00:00Z'), now)).toMatch(/Некоррект/)
  })
})

describe('bookingConflicts / reservationConflicts', () => {
  it('активная бронь конфликтует, отменённая нет', () => {
    const b = { startAt: T('2026-01-01T10:00:00Z'), endAt: T('2026-01-01T11:00:00Z'), status: 'ACTIVE' }
    const cancelled = { ...b, status: 'CANCELLED' }
    expect(bookingConflicts(T('2026-01-01T10:30:00Z'), T('2026-01-01T11:30:00Z'), b)).toBe(true)
    expect(bookingConflicts(T('2026-01-01T10:30:00Z'), T('2026-01-01T11:30:00Z'), cancelled)).toBe(false)
  })
  it('резерв учитывает статус', () => {
    const r = { startAt: T('2026-01-01T10:00:00Z'), endAt: T('2026-01-01T11:00:00Z'), status: 'RELEASED' }
    expect(reservationConflicts(T('2026-01-01T10:30:00Z'), T('2026-01-01T11:30:00Z'), r)).toBe(false)
  })
})

describe('computeExecutionState', () => {
  it('нет обязательств → PLANNED', () => {
    expect(computeExecutionState([])).toBe('PLANNED')
  })
  it('есть активные → IN_PROGRESS', () => {
    expect(computeExecutionState([{ status: 'PENDING' }])).toBe('IN_PROGRESS')
    expect(computeExecutionState([{ status: 'DONE' }, { status: 'ACCEPTED' }])).toBe('IN_PROGRESS')
  })
  it('все завершены с DONE → COMPLETED', () => {
    expect(computeExecutionState([{ status: 'DONE' }, { status: 'CANCELLED' }])).toBe('COMPLETED')
  })
  it('все отменены → PLANNED', () => {
    expect(computeExecutionState([{ status: 'CANCELLED' }])).toBe('PLANNED')
  })
})

describe('nextExecutorStatus', () => {
  it('accept: PENDING → ACCEPTED; повтор — идемпотентен', () => {
    expect(nextExecutorStatus('PENDING', 'accept')).toEqual({ ok: true, status: 'ACCEPTED' })
    expect(nextExecutorStatus('ACCEPTED', 'accept')).toMatchObject({ ok: true, idempotent: true })
  })
  it('accept после отмены запрещён', () => {
    expect(nextExecutorStatus('CANCELLED', 'accept').ok).toBe(false)
  })
  it('start требует ACCEPTED', () => {
    expect(nextExecutorStatus('PENDING', 'start').ok).toBe(false)
    expect(nextExecutorStatus('ACCEPTED', 'start')).toEqual({ ok: true, status: 'IN_PROGRESS' })
    expect(nextExecutorStatus('IN_PROGRESS', 'start')).toMatchObject({ ok: true, idempotent: true })
  })
  it('done требует IN_PROGRESS', () => {
    expect(nextExecutorStatus('ACCEPTED', 'done').ok).toBe(false)
    expect(nextExecutorStatus('IN_PROGRESS', 'done')).toEqual({ ok: true, status: 'DONE' })
    expect(nextExecutorStatus('DONE', 'done')).toMatchObject({ ok: true, idempotent: true })
  })
})

describe('canActOnExecutor', () => {
  it('только назначенный исполнитель', () => {
    expect(canActOnExecutor({ executorUserId: 'u1' }, 'u1')).toBe(true)
    expect(canActOnExecutor({ executorUserId: 'u1' }, 'u2')).toBe(false)
    expect(canActOnExecutor({ executorUserId: null }, 'u1')).toBe(false)
  })
})
