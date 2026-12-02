'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()

  useEffect(() => {
    // Точка подключения мониторинга (Sentry и т.п.)
    console.error('[boundary] ошибка рендера:', error)
  }, [error])

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-20 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-warning/10">
        <AlertTriangle className="h-7 w-7 text-warning" aria-hidden />
      </div>
      <h1 className="mt-4 text-xl font-semibold text-foreground">Что-то пошло не так</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Раздел не удалось отобразить. Мы уже записали ошибку — попробуйте повторить или вернуться на главную.
      </p>
      {error.digest && <p className="mt-1 text-xs text-muted-foreground/70">Код ошибки: {error.digest}</p>}
      <div className="mt-6 flex gap-3">
        <Button onClick={reset} className="gap-2 bg-primary hover:bg-primary-hover">
          <RotateCcw className="h-4 w-4" /> Повторить
        </Button>
        <Button variant="outline" onClick={() => router.push('/')}>
          На главную
        </Button>
      </div>
    </div>
  )
}
