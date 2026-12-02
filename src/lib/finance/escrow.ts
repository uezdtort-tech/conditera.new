// Эскроу: сроки разблокировки и автоподтверждения.
// Чистые функции поверх timestamp'ов; события самой проводки — в ledger.ts
// (completionLines / refundLines) и docs/domain/financial-model.md.

import { AUTO_CONFIRM_HOURS, QUALITY_CLAIM_WINDOW_HOURS } from './config'

const HOUR_MS = 3_600_000

export interface EscrowTimelineInput {
  /** Момент успешной оплаты (статус PAID) */
  paidAt: Date
  /** Момент передачи изделия покупателю (HANDED_OVER); null, если ещё не передано */
  handedOverAt: Date | null
  /** Момент завершения заказа (COMPLETED); null, если ещё не завершён */
  completedAt: Date | null
}

export interface EscrowTimeline {
  /** Средства в эскроу? */
  inEscrow: boolean
  /** Момент автоподтверждения (если покупатель молчит), null до передачи */
  autoConfirmAt: Date | null
  /** Конец окна претензии по качеству */
  qualityClaimWindowEndsAt: Date | null
  /** Средства разблокированы в баланс кондитера? */
  released: boolean
}

export function escrowTimeline(input: EscrowTimelineInput): EscrowTimeline {
  const autoConfirmAt = input.handedOverAt
    ? new Date(input.handedOverAt.getTime() + AUTO_CONFIRM_HOURS * HOUR_MS)
    : null

  const qualityClaimWindowEndsAt = input.handedOverAt
    ? new Date(input.handedOverAt.getTime() + QUALITY_CLAIM_WINDOW_HOURS * HOUR_MS)
    : null

  const released =
    input.completedAt !== null &&
    input.completedAt.getTime() <=
      (autoConfirmAt?.getTime() ?? Number.POSITIVE_INFINITY)

  return {
    inEscrow: input.paidAt !== null && !released,
    autoConfirmAt,
    qualityClaimWindowEndsAt,
    released,
  }
}

/** Нужно ли автоподтверждение сейчас (SYSTEM-переход HANDED_OVER → COMPLETED) */
export function isAutoConfirmDue(handedOverAt: Date, now: Date): boolean {
  return now.getTime() >= handedOverAt.getTime() + AUTO_CONFIRM_HOURS * HOUR_MS
}
