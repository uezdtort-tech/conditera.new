// Чистая логика агрегата исполнения единого заказа (волна 7).
// Обязательства исполнителей независимы: отмена некритичного обязательства
// НЕ проваливает заказ — агрегат пересчитывается по активным статусам.

export type ExecutorStatus = 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED'

export interface ExecutorLike {
  status: string
}

export type ExecutionState = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED'

const ACTIVE: readonly string[] = ['PENDING', 'ACCEPTED', 'IN_PROGRESS']

// Правила агрегата:
//  - нет обязательств            → PLANNED
//  - есть активные               → IN_PROGRESS
//  - все завершены, есть DONE    → COMPLETED
//  - все отменены (нет DONE)     → PLANNED (исполнение ещё не началось)
export function computeExecutionState(executors: ExecutorLike[]): ExecutionState {
  if (executors.length === 0) return 'PLANNED'
  const hasActive = executors.some((e) => ACTIVE.includes(e.status))
  if (hasActive) return 'IN_PROGRESS'
  const hasDone = executors.some((e) => e.status === 'DONE')
  return hasDone ? 'COMPLETED' : 'PLANNED'
}

// Допустимые переходы статуса обязательства исполнителем
export function nextExecutorStatus(
  current: string,
  action: 'accept' | 'start' | 'done'
): { ok: boolean; status?: ExecutorStatus; idempotent?: boolean; reason?: string } {
  switch (action) {
    case 'accept':
      if (current === 'PENDING') return { ok: true, status: 'ACCEPTED' }
      if (current === 'ACCEPTED' || current === 'IN_PROGRESS' || current === 'DONE') {
        return { ok: true, idempotent: true }
      }
      return { ok: false, reason: 'Обязательство отменено — принять его нельзя' }
    case 'start':
      if (current === 'ACCEPTED') return { ok: true, status: 'IN_PROGRESS' }
      if (current === 'IN_PROGRESS') return { ok: true, idempotent: true }
      if (current === 'PENDING') return { ok: false, reason: 'Сначала примите обязательство' }
      return { ok: false, reason: `Действие недоступно для статуса ${current}` }
    case 'done':
      if (current === 'IN_PROGRESS') return { ok: true, status: 'DONE' }
      if (current === 'DONE') return { ok: true, idempotent: true }
      if (current === 'ACCEPTED' || current === 'PENDING') {
        return { ok: false, reason: 'Сначала начните исполнение' }
      }
      return { ok: false, reason: `Действие недоступно для статуса ${current}` }
    default:
      return { ok: false, reason: 'Неизвестное действие' }
  }
}

// Кому разрешено менять статус обязательства: только назначенный исполнитель
export function canActOnExecutor(
  executor: { executorUserId: string | null },
  userId: string
): boolean {
  return executor.executorUserId === userId && executor.executorUserId !== null
}
