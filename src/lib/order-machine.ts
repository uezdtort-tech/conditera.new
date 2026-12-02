// Серверная машина состояний заказа. Переходы проверяются ТОЛЬКО на сервере,
// с проверкой роли и текущего состояния. Данные клиента не доверяются.

export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'PAID'
  | 'ACCEPTED'
  | 'IN_PRODUCTION'
  | 'QUALITY_CHECK'
  | 'READY'
  | 'HANDOVER_PENDING'
  | 'HANDED_OVER'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED'

export type ActorRole = 'BUYER' | 'MASTER' | 'SYSTEM'

interface Transition {
  message: string
}

// Разрешённые переходы: (текущее состояние, роль) → новое состояние
const TRANSITIONS: Record<string, Record<string, Partial<Record<ActorRole, Transition>>>> = {
  AWAITING_PAYMENT: {
    PAID: {
      BUYER: { message: 'Оплата прошла, средства зачислены на защищённый счёт сделки' },
      SYSTEM: { message: 'Оплата подтверждена платёжной системой' },
    },
    CANCELLED: {
      BUYER: { message: 'Заказ отменён покупателем до оплаты' },
      MASTER: { message: 'Заказ отклонён кондитером до оплаты' },
    },
  },
  PAID: {
    ACCEPTED: {
      MASTER: { message: 'Кондитер принял заказ в работу' },
    },
    CANCELLED: {
      BUYER: { message: 'Заказ отменён покупателем, начат возврат средств' },
      MASTER: { message: 'Заказ отменён кондитером, начат возврат средств' },
    },
  },
  ACCEPTED: {
    IN_PRODUCTION: {
      MASTER: { message: 'Производство началось' },
    },
    CANCELLED: {
      BUYER: { message: 'Заказ отменён покупателем до начала производства' },
      MASTER: { message: 'Заказ отменён кондитером, начат возврат средств' },
    },
  },
  IN_PRODUCTION: {
    QUALITY_CHECK: {
      MASTER: { message: 'Изделие готово, проходит проверку качества' },
    },
    DISPUTED: {
      BUYER: { message: 'Открыт спор по заказу' },
    },
  },
  QUALITY_CHECK: {
    READY: {
      MASTER: { message: 'Проверка качества пройдена, заказ готов' },
    },
    IN_PRODUCTION: {
      MASTER: { message: 'Замечание по качеству устраняется, производство продолжается' },
    },
    DISPUTED: {
      BUYER: { message: 'Открыт спор по заказу' },
    },
  },
  READY: {
    HANDOVER_PENDING: {
      MASTER: { message: 'Передача назначена, ожидается встреча с покупателем' },
    },
    DISPUTED: {
      BUYER: { message: 'Открыт спор по заказу' },
    },
  },
  HANDOVER_PENDING: {
    HANDED_OVER: {
      MASTER: { message: 'Изделие передано покупателю' },
    },
    DISPUTED: {
      BUYER: { message: 'Открыт спор: изделие не получено или не соответствует согласованному' },
    },
  },
  HANDED_OVER: {
    COMPLETED: {
      BUYER: { message: 'Покупатель подтвердил передачу, расчёты завершены' },
      SYSTEM: { message: 'Автоподтверждение: срок подтверждения истёк, расчёты завершены' },
    },
    DISPUTED: {
      BUYER: { message: 'Открыт спор по заказу после передачи' },
    },
  },
  DISPUTED: {
    HANDED_OVER: {
      SYSTEM: { message: 'Спор решён в пользу сделки, передача подтверждена' },
    },
    COMPLETED: {
      SYSTEM: { message: 'Спор решён, заказ завершён' },
    },
  },
}

export function canTransition(
  current: OrderStatus,
  next: OrderStatus,
  role: ActorRole
): Transition | null {
  const byStatus = TRANSITIONS[current]
  if (!byStatus) return null
  const byNext = byStatus[next]
  if (!byNext) return null
  return byNext[role] ?? null
}

export const ACTIVE_STATUSES: OrderStatus[] = [
  'AWAITING_PAYMENT',
  'PAID',
  'ACCEPTED',
  'IN_PRODUCTION',
  'QUALITY_CHECK',
  'READY',
  'HANDOVER_PENDING',
  'HANDED_OVER',
]

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    AWAITING_PAYMENT: 'Ожидает оплаты',
    PAID: 'Оплачен',
    ACCEPTED: 'Принят в работу',
    IN_PRODUCTION: 'В производстве',
    QUALITY_CHECK: 'Проверка качества',
    READY: 'Готов к передаче',
    HANDOVER_PENDING: 'Передача назначена',
    HANDED_OVER: 'Передан покупателю',
    COMPLETED: 'Завершён',
    CANCELLED: 'Отменён',
    DISPUTED: 'Спор',
  }
  return labels[status] ?? status
}

// Производственные этапы (4.8 ТЗ)
export const PRODUCTION_STAGES = [
  'Принят в работу',
  'Резерв ингредиентов',
  'Подготовка',
  'Выпечка',
  'Охлаждение',
  'Сборка',
  'Декор',
  'Проверка качества',
  'Упаковка',
  'Готово',
]
