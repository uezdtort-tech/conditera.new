'use client'

// Глобальная граница ошибок: перехватывает падения корневого layout.
// Рендерит самодостаточный HTML (без шапки/футера), т.к. layout уже сломан.

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ru">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#fafaf9' }}>
        <div style={{ maxWidth: 480, margin: '0 auto', padding: '80px 16px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#1c1917' }}>
            Критическая ошибка приложения
          </h1>
          <p style={{ marginTop: 8, fontSize: 14, color: '#57534e' }}>
            Попробуйте перезагрузить страницу. Если ошибка повторяется — напишите нам: hello@conditera.ru
          </p>
          {error.digest && (
            <p style={{ marginTop: 4, fontSize: 12, color: '#a8a29e' }}>Код: {error.digest}</p>
          )}
          <button
            onClick={reset}
            style={{
              marginTop: 24,
              padding: '10px 20px',
              borderRadius: 8,
              border: 'none',
              background: '#9f1239',
              color: '#fff',
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Перезагрузить
          </button>
        </div>
      </body>
    </html>
  )
}
