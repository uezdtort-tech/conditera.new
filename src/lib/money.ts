// Все денежные суммы хранятся целыми числами в копейках (минимальные единицы валюты RUB).

export function kopecksToRubles(kopecks: number): number {
  return Math.round(kopecks) / 100
}

export function rublesToKopecks(rubles: number): number {
  return Math.round(rubles * 100)
}

export function formatMoney(kopecks: number): string {
  const rubles = kopecksToRubles(kopecks)
  return `${rubles.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`
}

// Комиссия платформы: 12%, не меньше 50 ₽
export const COMMISSION_RATE = 0.12
export const MIN_COMMISSION_KOPECKS = 5000
// Сервисный сбор покупателя: 3%, не меньше 30 ₽
export const SERVICE_FEE_RATE = 0.03
export const MIN_SERVICE_FEE_KOPECKS = 3000

export function calcCommission(itemsTotalKopecks: number): number {
  return Math.max(MIN_COMMISSION_KOPECKS, Math.round(itemsTotalKopecks * COMMISSION_RATE))
}

export function calcServiceFee(itemsTotalKopecks: number): number {
  return Math.max(MIN_SERVICE_FEE_KOPECKS, Math.round(itemsTotalKopecks * SERVICE_FEE_RATE))
}

// Доставка: фиксированная базовая ставка, за самовывоз не взимается
export const DELIVERY_FEE_KOPECKS = 30000
