'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'
import { Palette, Monitor, Sun, Moon, Check } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { PALETTES, PALETTE_STORAGE_KEY, isValidPalette } from '@/lib/palette'

// ---- Внешняя система: data-palette на <html> + localStorage ----

function getPaletteSnapshot(): string {
  if (typeof document === 'undefined') return 'berry'
  return document.documentElement.getAttribute('data-palette') ?? 'berry'
}

function subscribePalette(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-palette'],
  })
  return () => observer.disconnect()
}

function applyPaletteToDocument(id: string) {
  document.documentElement.setAttribute('data-palette', id)
  try {
    localStorage.setItem(PALETTE_STORAGE_KEY, id)
  } catch {
    // приватный режим — просто не сохраняем выбор
  }
}

/**
 * Переключатель цветовых схем: тема (светлая / тёмная / системная)
 * и палитра акцентов (data-palette на <html>).
 * Начальное значение палитры проставляет inline-скрипт в layout.tsx — без мигания.
 */
export function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme()
  const palette = useSyncExternalStore(subscribePalette, getPaletteSnapshot, () => 'berry')

  const applyPalette = useCallback((id: string) => applyPaletteToDocument(id), [])

  const themes = [
    { id: 'light', label: 'Светлая', icon: Sun },
    { id: 'dark', label: 'Тёмная', icon: Moon },
    { id: 'system', label: 'Системная', icon: Monitor },
  ] as const

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Настройки внешнего вида: тема и цветовая схема"
        >
          <Palette className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Тема</DropdownMenuLabel>
        {themes.map(({ id, label, icon: Icon }) => (
          <DropdownMenuItem key={id} onClick={() => setTheme(id)} className="gap-2">
            <Icon className="h-4 w-4" />
            <span className="flex-1">{label}</span>
            {theme === id && <Check className="h-4 w-4 text-primary" aria-hidden />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Цветовая схема</DropdownMenuLabel>
        {PALETTES.map((p) => (
          <DropdownMenuItem
            key={p.id}
            onClick={() => applyPalette(p.id)}
            className="gap-2"
            aria-pressed={palette === p.id}
          >
            <span
              className="h-5 w-5 shrink-0 rounded-full border border-border"
              style={{
                background: `linear-gradient(135deg, ${p.swatch[0]} 50%, ${p.swatch[1]} 50%)`,
              }}
              aria-hidden
            />
            <span className="flex-1">
              {p.name}
              <span className="block text-xs text-muted-foreground">{p.description}</span>
            </span>
            {palette === p.id && <Check className="h-4 w-4 text-primary" aria-hidden />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-xs text-muted-foreground" role="status">
          {resolvedTheme === 'dark' ? 'Сейчас: тёмная тема' : 'Сейчас: светлая тема'}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
