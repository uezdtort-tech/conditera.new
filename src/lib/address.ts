// ============ СТРУКТУРИРОВАННЫЙ АДРЕС (безопасный переход от строки) ============
// Ревизия адресной модели: строка Order.address остаётся каноническим
// отображением и источником для СТАРЫХ заказов; addressJson — дополнительный
// структурный снимок (value/city/street/house/fias), пишется при создании
// заказа, когда клиент передал разбор адреса (подсказки /api/dadata/address).
// Старые заказы не мигрируют принудительно: поле nullable, читатели сначала
// addressJson, затем строка. Нормализация подсказок — normalizeAddress из
// lib/dadata (live | fallback).

import { z } from 'zod'

export const structuredAddressSchema = z
  .object({
    value: z.string().trim().min(5, 'Укажите полный адрес').max(500),
    city: z.string().trim().min(2, 'Укажите город').max(100),
    street: z.string().trim().max(200).optional(),
    house: z.string().trim().max(20).optional(),
    fias: z
      .string()
      .regex(/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i, 'Некорректный ФИАС GUID')
      .optional(),
  })
  .strict()

export type StructuredAddress = z.infer<typeof structuredAddressSchema>

/** Безопасный разбор адреса, пришедшего с клиента (null вместо исключения) */
export function sanitizeStructuredAddress(raw: unknown): StructuredAddress | null {
  const parsed = structuredAddressSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}
