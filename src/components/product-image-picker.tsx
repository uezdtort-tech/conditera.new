'use client'

// ============ Пикер галереи изделия ============
// Главное фото + до 6 дополнительных ракурсов одного изделия (разрез,
// вид сбоку/сверху, упаковка, текстура, декор). Источники фото:
//  - загрузка файла с устройства (JPEG/PNG/WebP, до 5 МБ) через /api/confectioner/upload
//  - библиотека готовых изображений платформы (prop `library`)

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, ApiClientError } from '@/lib/api-client'
import { MAX_ADDITIONAL_PRODUCT_IMAGES, MAX_PRODUCT_IMAGES } from '@/lib/product-images'
import { ImagePlus, Star, Trash2, Upload, X } from 'lucide-react'

export function ProductImagePicker({
  value,
  onChange,
  library = [],
  disabled = false,
}: {
  value: string[]
  onChange: (urls: string[]) => void
  /** Готовые изображения платформы для выбора без загрузки файла */
  library?: string[]
  disabled?: boolean
}) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const full = value.length >= MAX_PRODUCT_IMAGES
  const canAddMore = !full

  const addUrl = (url: string) => {
    const trimmed = url.trim()
    if (!trimmed) return
    if (value.includes(trimmed)) {
      toast.info('Это фото уже добавлено в галерею')
      return
    }
    if (value.length >= MAX_PRODUCT_IMAGES) {
      toast.error(`Максимум ${MAX_PRODUCT_IMAGES} фото: главное + ${MAX_ADDITIONAL_PRODUCT_IMAGES} ракурсов`)
      return
    }
    onChange([...value, trimmed])
  }

  const removeAt = (index: number) => {
    onChange(value.filter((_, i) => i !== index))
  }

  const makeMain = (index: number) => {
    if (index === 0) return
    const next = [...value]
    const [picked] = next.splice(index, 1)
    onChange([picked, ...next])
  }

  const uploadFile = async (file: File) => {
    if (!/\/(jpeg|png|webp)$/i.test(file.type)) {
      toast.error('Поддерживаются только изображения JPEG, PNG или WebP')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Файл слишком большой: максимальный размер 5 МБ')
      return
    }
    setUploading(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('read-failed'))
        reader.readAsDataURL(file)
      })
      const res = await api<{ url: string }>('/api/confectioner/upload', {
        method: 'POST',
        body: { dataUrl, folder: 'products' },
      })
      addUrl(res.url)
      toast.success('Фото загружено')
      setPickerOpen(false)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось загрузить фото')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-2">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void uploadFile(file)
        }}
      />

      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Галерея изделия">
          {value.map((url, i) => (
            <li
              key={url}
              className="group relative h-24 w-24 overflow-hidden rounded-lg border border-border bg-muted"
            >
              <img src={url} alt={i === 0 ? 'Главное фото' : `Ракурс ${i}`} className="h-full w-full object-cover" />
              {i === 0 && (
                <span className="absolute left-1 top-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  Главное
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-card/90 p-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                {i !== 0 && (
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded text-primary hover:bg-primary-soft"
                    onClick={() => makeMain(i)}
                    aria-label="Сделать главным фото"
                    title="Сделать главным"
                  >
                    <Star className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  className="flex h-7 w-7 items-center justify-center rounded text-destructive hover:bg-destructive/10"
                  onClick={() => removeAt(i)}
                  aria-label="Удалить фото из галереи"
                  title="Удалить"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
          {canAddMore && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setPickerOpen(true)}
              className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              aria-label={`Добавить фото (${value.length} из ${MAX_PRODUCT_IMAGES})`}
            >
              <ImagePlus className="h-5 w-5" />
              <span className="text-xs">Добавить</span>
            </button>
          )}
        </ul>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-11 border-border"
          disabled={disabled}
          onClick={() => setPickerOpen(true)}
        >
          <ImagePlus className="h-4 w-4" /> Добавить фото
        </Button>
      )}

      <p className="text-xs text-muted-foreground">
        Первое фото — главное на карточке. Остальные — ракурсы одного изделия: разрез, вид сбоку,
        упаковка и т.д. Максимум {MAX_PRODUCT_IMAGES} фото (главное + {MAX_ADDITIONAL_PRODUCT_IMAGES}{' '}
        ракурсов), до 5 МБ, JPEG/PNG/WebP.
      </p>

      <Dialog open={pickerOpen} onOpenChange={(open) => !uploading && setPickerOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-foreground">Добавить фото</DialogTitle>
            <DialogDescription>
              Загрузите файл с устройства или выберите готовое изображение из библиотеки платформы.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="h-11 bg-primary hover:bg-primary-hover"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                {uploading ? 'Загружаем…' : 'Загрузить файл'}
              </Button>
            </div>

            {library.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-foreground">Библиотека платформы</p>
                <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto scrollbar-thin sm:grid-cols-4">
                  {library.map((url) => (
                    <button
                      key={url}
                      type="button"
                      className="group relative aspect-square overflow-hidden rounded-lg border border-border transition-colors hover:border-primary"
                      onClick={() => {
                        addUrl(url)
                      }}
                      aria-label={`Выбрать ${url.replace('/products/', '')}`}
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                      {value.includes(url) && (
                        <span className="absolute inset-0 flex items-center justify-center bg-primary/40">
                          <X className="h-5 w-5 text-primary-foreground" aria-hidden />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
