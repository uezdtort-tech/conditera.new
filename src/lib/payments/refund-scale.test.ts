import { describe, it, expect } from 'vitest'
import { scaleLedgerLinesForPartialRefund, masterPayoutShareKopecks, type LedgerEntryLike } from './order-payment'

// исходная проводка ORDER_PAYMENT (как в ledger.ts paymentLines)
const original: LedgerEntryLike[] = [
  { accountCode: 'BUYER_PAID', direction: 'debit', amountKopecks: 500000 },
  { accountCode: 'MASTER_ESCROW', direction: 'credit', amountKopecks: 400000 },
  { accountCode: 'PLATFORM_COMMISSION', direction: 'credit', amountKopecks: 50000 },
  { accountCode: 'SERVICE_FEE', direction: 'credit', amountKopecks: 50000 },
]

describe('scaleLedgerLinesForPartialRefund', () => {
  it('сумма линий = сумме возврата, направления отражены', () => {
    const lines = scaleLedgerLinesForPartialRefund(original, 150000, 500000)
    const debits = lines.filter((l) => l.direction === 'debit').reduce((s, l) => s + l.amountKopecks, 0)
    const credits = lines.filter((l) => l.direction === 'credit').reduce((s, l) => s + l.amountKopecks, 0)
    expect(debits).toBe(150000)
    expect(credits).toBe(150000)
    expect(lines.find((l) => l.accountCode === 'BUYER_PAID')?.direction).toBe('credit')
    expect(lines.find((l) => l.accountCode === 'MASTER_ESCROW')?.direction).toBe('debit')
  })
  it('полный возврат эквивалентен точному зеркалу', () => {
    const lines = scaleLedgerLinesForPartialRefund(original, 500000, 500000)
    expect(lines.map((l) => [l.accountCode, l.direction, l.amountKopecks])).toEqual(
      original.map((e) => [e.accountCode, e.direction === 'debit' ? 'credit' : 'debit', e.amountKopecks])
    )
  })
  it('дробные доли распределяются без потери копеек', () => {
    // 1/3 от 500000 = 166666.67 → 166667 копеек ровно
    const lines = scaleLedgerLinesForPartialRefund(original, 166667, 500000)
    const total = lines.reduce((s, l) => s + l.amountKopecks, 0)
    expect(total).toBe(333334) // debit + credit
    const debits = lines.filter((l) => l.direction === 'debit').reduce((s, l) => s + l.amountKopecks, 0)
    expect(debits).toBe(166667)
  })
  it('ошибки: неположительные суммы и превышение', () => {
    expect(() => scaleLedgerLinesForPartialRefund(original, 0, 500000)).toThrow()
    expect(() => scaleLedgerLinesForPartialRefund(original, 600000, 500000)).toThrow()
    expect(() => scaleLedgerLinesForPartialRefund(original, 100000, 0)).toThrow()
  })
})

describe('masterPayoutShareKopecks', () => {
  it('доля мастера пропорциональна и ограничена', () => {
    expect(masterPayoutShareKopecks(400000, 150000, 500000)).toBe(120000)
    expect(masterPayoutShareKopecks(400000, 500000, 500000)).toBe(400000)
    expect(masterPayoutShareKopecks(400000, 700000, 500000)).toBe(400000)
    expect(masterPayoutShareKopecks(400000, 100000, 0)).toBe(0)
  })
})
