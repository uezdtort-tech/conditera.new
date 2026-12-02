// ============ ПАЛИТРЫ АКЦЕНТОВ (цветовые схемы бренда) ============
// Каждая палитра — data-palette на <html>; CSS-переопределения в globals.css.
// Дефолтная «Ягодная» — базовые переменные :root, переопределения не требуются.

export type Palette = {
  id: string
  name: string
  description: string
  /** два цвета для кружка-свотча в переключателе */
  swatch: [string, string]
}

export const PALETTES: Palette[] = [
  {
    id: 'berry',
    name: 'Ягодная',
    description: 'Малиново-винный акцент — фирменная схема',
    swatch: ['#8F304F', '#F1E2E6'],
  },
  {
    id: 'caramel',
    name: 'Карамельная',
    description: 'Тёплый карамельно-медовый акцент',
    swatch: ['#A26A32', '#F2E7D8'],
  },
  {
    id: 'pistachio',
    name: 'Фисташковая',
    description: 'Спокойный зелёный акцент',
    swatch: ['#4F7A55', '#E2ECE0'],
  },
  {
    id: 'chocolate',
    name: 'Шоколадная',
    description: 'Глубокий шоколадно-коричневый акцент',
    swatch: ['#5C4232', '#EBE0D6'],
  },
]

export const PALETTE_STORAGE_KEY = 'conditera-palette'

export function isValidPalette(id: string): boolean {
  return PALETTES.some((p) => p.id === id)
}
