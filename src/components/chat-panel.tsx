'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, ApiClientError, formatDateTime } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { ChatMessage } from '@/types'

export function ChatPanel({ orderId, requestId, compact }: { orderId?: string; requestId?: string; compact?: boolean }) {
  const user = useApp((s) => s.user)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [assistantMode, setAssistantMode] = useState(false)
  const [asking, setAsking] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const query = orderId ? `orderId=${encodeURIComponent(orderId)}` : requestId ? `requestId=${encodeURIComponent(requestId)}` : null

  const load = useCallback(async () => {
    if (!query) return
    try {
      const data = await api<{ messages: ChatMessage[] }>(`/api/messages?${query}`)
      setMessages(data.messages)
    } catch {
      // тихо игнорируем ошибки опроса
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => {
    setLoading(true)
    setAssistantMode(false)
    load()
    const timer = setInterval(load, 5000)
    return () => clearInterval(timer)
  }, [load])

  // открытая переписка считается прочитанной (fire-and-forget)
  useEffect(() => {
    if (!query || loading) return
    api('/api/messages', { method: 'PATCH', body: Object.fromEntries(new URLSearchParams(query)) }).catch(() => {})
  }, [query, loading, messages.length])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || sending || asking) return
    if (assistantMode) return askAssistant(value)
    setSending(true)
    try {
      await api('/api/messages', { method: 'POST', body: { orderId, requestId, text: value } })
      setText('')
      await load()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось отправить сообщение')
    } finally {
      setSending(false)
    }
  }

  // вопрос ИИ-помощнику: ответ приходит системным сообщением (isSystem) в этот же чат
  const askAssistant = async (question: string) => {
    setAsking(true)
    try {
      await api('/api/assistant/ask', { method: 'POST', body: { question, requestId } })
      setText('')
      await load()
      setAssistantMode(false)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Помощник не ответил, попробуйте ещё раз')
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="flex flex-col rounded-xl border border-border bg-muted/50">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h3 className="text-sm font-semibold text-foreground">Чат</h3>
        {requestId && (
          <button
            type="button"
            onClick={() => setAssistantMode((v) => !v)}
            className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
              assistantMode ? 'bg-primary text-white' : 'border border-border text-muted-foreground hover:text-foreground'
            }`}
            title="Ответы по правилам платформы из базы знаний"
          >
            🤖 {assistantMode ? 'Режим помощника' : 'Спросить помощника'}
          </button>
        )}
      </div>
      <div
        ref={scrollRef}
        className={`max-h-96 overflow-y-auto px-4 py-3 ${compact ? 'h-64' : 'h-96'}`}
      >
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
            <Skeleton className="h-10 w-3/5" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-sm italic text-muted-foreground">
            Сообщений пока нет. Напишите первым!
          </p>
        ) : (
          <div className="space-y-2.5">
            {messages.map((m) => {
              if (m.isSystem) {
                return (
                  <p key={m.id} className="text-center text-xs italic text-muted-foreground whitespace-pre-line">
                    {m.text} · {formatDateTime(m.createdAt)}
                  </p>
                )
              }
              const own = user?.id === m.senderId
              return (
                <div key={m.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                  <span className="mb-0.5 text-[11px] text-muted-foreground">
                    {m.sender?.name ?? 'Пользователь'} · {formatDateTime(m.createdAt)}
                    {own && (m.readAt ? ' ✓✓' : ' ✓')}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words ${
                      own ? 'bg-primary text-white' : 'border border-border bg-card text-foreground'
                    }`}
                  >
                    {m.text}
                    {m.mediaUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.mediaUrl}
                        alt="Вложение"
                        className="mt-2 max-h-48 rounded-lg border border-border object-cover"
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-border bg-card p-3">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={assistantMode ? 'Спросите помощника о правилах платформы…' : 'Введите сообщение…'}
          className="flex-1"
        />
        <Button type="submit" disabled={sending || asking || !text.trim()} className="bg-primary hover:bg-primary-hover">
          {sending || asking ? '…' : assistantMode ? 'Спросить' : 'Отправить'}
        </Button>
      </form>
    </div>
  )
}
