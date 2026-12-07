import { describe, it, expect } from 'vitest'
import { computeRefundState, parseOrderMomentMetadata, mergeOrderMomentMetadata, buildSnapshot } from './moment-events'
import { decideReconciliation } from './reconcile'

describe('computeRefundState (накопление возвратов)', () => {
  it('частичный: накопленная < оплаченной — isFull false', () => {
    const s = computeRefundState(100000, 0, 30000)
    expect(s).toEqual({ refundAmountKopecks: 30000, accumulatedKopecks: 30000, isFull: false })
  })
  it('второй частичный суммируется', () => {
    const s = computeRefundState(100000, 30000, 45000)
    expect(s.accumulatedKopecks).toBe(75000)
    expect(s.isFull).toBe(false)
  })
  it('равенство оплаченной сумме — полный', () => {
    expect(computeRefundState(100000, 60000, 40000).isFull).toBe(true)
  })
  it('переплата (гонка возвратов) — всё равно полный', () => {
    expect(computeRefundState(100000, 90000, 20000).isFull).toBe(true)
  })
  it('отрицательные входы не ломают расчёт', () => {
    expect(computeRefundState(100000, -5, 20000).accumulatedKopecks).toBe(20000)
    expect(computeRefundState(100000, 0, -100).refundAmountKopecks).toBe(0)
  })
})

describe('parseOrderMomentMetadata (проекция metadata.personal_moment)', () => {
  const valid = {
    momentId: 'pm1',
    positionIds: ['pos1'],
    snapshot: [{ positionId: 'pos1', title: 'Торт', qty: 1, priceKopecks: 400000 }],
    attachedAt: '2026-12-07T00:00:00.000Z',
  }
  it('валидная проекция читается', () => {
    const parsed = parseOrderMomentMetadata(JSON.stringify({ personal_moment: valid, other: 1 }))
    expect(parsed?.momentId).toBe('pm1')
    expect(parsed?.snapshot[0].title).toBe('Торт')
  })
  it('битый JSON → null', () => {
    expect(parseOrderMomentMetadata('{oops')).toBeNull()
    expect(parseOrderMomentMetadata(null)).toBeNull()
    expect(parseOrderMomentMetadata('')).toBeNull()
  })
  it('структура без personal_moment / без momentId → null', () => {
    expect(parseOrderMomentMetadata('{}')).toBeNull()
    expect(parseOrderMomentMetadata(JSON.stringify({ personal_moment: {} }))).toBeNull()
  })
  it('мусорные элементы снимка отфильтровываются', () => {
    const dirty = { ...valid, snapshot: [{ nope: true }, { positionId: 'p2', title: 'Пончик', qty: 2, priceKopecks: 5000 }] }
    const parsed = parseOrderMomentMetadata(JSON.stringify({ personal_moment: dirty }))
    expect(parsed?.snapshot.length).toBe(1)
    expect(parsed?.snapshot[0].positionId).toBe('p2')
  })
})

describe('mergeOrderMomentMetadata', () => {
  it('сохраняет прочие ключи metadata и перезаписывает проекцию', () => {
    const merged = mergeOrderMomentMetadata(JSON.stringify({ source: 'cart', personal_moment: { momentId: 'old' } }), {
      momentId: 'new',
      positionIds: [],
      snapshot: [],
      attachedAt: 'now',
    })
    const parsed = JSON.parse(merged) as { source: string; personal_moment: { momentId: string } }
    expect(parsed.source).toBe('cart')
    expect(parsed.personal_moment.momentId).toBe('new')
  })
  it('битый существующий JSON не мешает', () => {
    const merged = mergeOrderMomentMetadata('!!!', { momentId: 'm', positionIds: [], snapshot: [], attachedAt: 'a' })
    expect((JSON.parse(merged) as { personal_moment: { momentId: string } }).personal_moment.momentId).toBe('m')
  })
})

describe('buildSnapshot', () => {
  it('снимок из позиций: id/название/кол-во/цена', () => {
    const snap = buildSnapshot([{ id: 'p1', title: 'Торт медовый', targetQty: 2, priceKopecks: 450000 }])
    expect(snap).toEqual([{ positionId: 'p1', title: 'Торт медовый', qty: 2, priceKopecks: 450000 }])
  })
})

describe('decideReconciliation (сверка Order↔PM)', () => {
  const meta = { momentId: 'pm1', positionIds: ['p1'], snapshot: [{ positionId: 'p1', title: 'Т', qty: 1, priceKopecks: 1 }], attachedAt: 'x' }
  const buyer = { buyerId: 'u1' }
  it('нет проекции → SKIP', () => {
    expect(decideReconciliation({ meta: null, moment: { userId: 'u1' }, order: buyer, itemCount: 3, linkExists: true })).toEqual(['SKIP_NO_PM_PROJECTION'])
  })
  it('момент исчез → флаг, связь не трогаем', () => {
    expect(decideReconciliation({ meta, moment: null, order: buyer, itemCount: 3, linkExists: true })).toEqual(['FLAG_MOMENT_MISSING'])
  })
  it('чужой владелец → FLAG_OWNER_MISMATCH (связь не восстанавливаем)', () => {
    expect(decideReconciliation({ meta, moment: { userId: 'other' }, order: buyer, itemCount: 3, linkExists: false })).toEqual(['FLAG_OWNER_MISMATCH'])
  })
  it('связь отсутствует → RESTORE_LINK; позиции на месте — без восстановления', () => {
    const actions = decideReconciliation({ meta, moment: { userId: 'u1' }, order: buyer, itemCount: 2, linkExists: false })
    expect(actions).toEqual(['RESTORE_LINK'])
  })
  it('позиции пропали, снимок есть → RESTORE_ITEMS_FROM_SNAPSHOT', () => {
    const actions = decideReconciliation({ meta, moment: { userId: 'u1' }, order: buyer, itemCount: 0, linkExists: true })
    expect(actions).toEqual(['RESTORE_ITEMS_FROM_SNAPSHOT'])
  })
  it('позиции пропали, снимка нет → FLAG_NO_SNAPSHOT (не притворяемся, что всё оформлено)', () => {
    const emptySnapshot = { ...meta, snapshot: [] }
    const actions = decideReconciliation({ meta: emptySnapshot, moment: { userId: 'u1' }, order: buyer, itemCount: 0, linkExists: true })
    expect(actions).toEqual(['FLAG_NO_SNAPSHOT'])
  })
  it('всё на месте → OK_LINK_PRESENT', () => {
    expect(decideReconciliation({ meta, moment: { userId: 'u1' }, order: buyer, itemCount: 2, linkExists: true })).toEqual(['OK_LINK_PRESENT'])
  })
})
