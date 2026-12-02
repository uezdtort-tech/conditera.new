// Выплаты кондитерам: холд-период, минимальная сумма, окно обработки.
// Чистые функции; правила описаны в docs/domain/financial-model.md.

import { MIN_PAYOUT_KOPECKS, PAYOUT_HOLD_HOURS } from './config'

const HOUR_MS = 3_600_000

export interface PayoutAvailabilityInput {
  /** Текущий баланс кондитера (MASTER_BALANCE), копейки */
  balanceKopecks: number
  /** Сумма всех завершений заказов, ещё не вышедших из холда, копейки */
  inHoldKopecks: number
  /** Момент последнего холдируемого завершения (releasedAt = completedAt + hold) */
  earliestHoldReleaseAt: Date | null
  now: Date
}

export interface PayoutAvailability {
  /** Доступно к выплате прямо сейчас, копейки */
  availableKopecks: number
  /** Сумма в холде, копейки */
  holdKopecks: number
  allowed: boolean
  /** Причина отказа: MIN_AMOUNT | HOLD | EMPTY */
  reason: 'MIN_AMOUNT' | 'HOLD' | 'EMPTY' | null
}

export function payoutAvailability(
  input: PayoutAvailabilityInput
): PayoutAvailability {
  const hold = Math.max(0, Math.round(input.inHoldKopecks))
  const stillInHold =
    input.earliestHoldReleaseAt !== null &&
    input.now.getTime() < input.earliestHoldReleaseAt.getTime()
  const available = Math.max(0, Math.round(input.balanceKopecks) - (stillInHold ? hold : 0))

  if (available <= 0) {
    return { availableKopecks: available, holdKopecks: hold, allowed: false, reason: 'EMPTY' }
  }
  if (available < MIN_PAYOUT_KOPECKS) {
    return { availableKopecks: available, holdKopecks: hold, allowed: false, reason: 'MIN_AMOUNT' }
  }
  return { availableKopecks: available, holdKopecks: hold, allowed: true, reason: null }
}

/** Дата выхода суммы из холда после завершения заказа */
export function holdReleaseDate(completedAt: Date): Date {
  return new Date(completedAt.getTime() + PAYOUT_HOLD_HOURS * HOUR_MS)
}

/**
 * Ближайшее окно обработки выплат: пн/чт 10:00 UTC.
 * Возвращает следующее окно строго после `now`.
 */
export function nextPayoutWindow(now: Date): Date {
  const date = new Date(now.getTime())
  date.setUTCHours(10, 0, 0, 0)
  // 1 = Monday, 4 = Thursday
  for (let i = 0; i < 8; i++) {
    const day = date.getUTCDay()
    if ((day === 1 || day === 4) && date.getTime() > now.getTime()) {
      return date
    }
    date.setUTCDate(date.getUTCDate() + 1)
    date.setUTCHours(10, 0, 0, 0)
  }
  throw new Error('finance: окно выплат не найдено')
}
