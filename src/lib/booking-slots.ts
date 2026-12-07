// Чистая логика слотов бронирования (волна 7).
// Пересечение: строгие неравенства — смежные слоты (вплотную) разрешены.
export function slotsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  return aStart < bEnd && bStart < aEnd
}

// Валидация запрашиваемого слота: корректность порядка и прошлое время.
export function validateSlot(startAt: Date, endAt: Date, now: Date = new Date()): string | null {
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return 'Некорректный формат времени слота'
  }
  if (endAt.getTime() <= startAt.getTime()) return 'Конец слота должен быть позже начала'
  if (startAt.getTime() < now.getTime()) return 'Слот в прошлом — выберите будущее время'
  const maxAheadMs = 180 * 24 * 3600_000 // не дальше полугода
  if (startAt.getTime() - now.getTime() > maxAheadMs) return 'Слот слишком далеко в будущем'
  return null
}

// Активная бронь пересекается с запрашиваемым слотом?
export function bookingConflicts(
  slotStart: Date,
  slotEnd: Date,
  booking: { startAt: Date; endAt: Date; status: string }
): boolean {
  if (booking.status !== 'ACTIVE') return false
  return slotsOverlap(slotStart, slotEnd, booking.startAt, booking.endAt)
}

// Активный резерв ресурса конфликтует с запрашиваемым окном?
export function reservationConflicts(
  slotStart: Date,
  slotEnd: Date,
  reservation: { startAt: Date; endAt: Date; status: string }
): boolean {
  if (reservation.status !== 'ACTIVE') return false
  return slotsOverlap(slotStart, slotEnd, reservation.startAt, reservation.endAt)
}
