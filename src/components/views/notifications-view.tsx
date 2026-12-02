'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api-client'
import { formatDateTime } from '@/lib/api-client'
import { useApp } from '@/lib/store'
import type { Notification } from '@/types'

export function NotificationsView() {
  const { setUnreadNotifications } = useApp()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<Notification[]>([])
  const [unread, setUnread] = useState(0)
  const [markingAll, setMarkingAll] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api<{ notifications: Notification[]; unread: number }>('/api/notifications')
      setItems(data.notifications)
      setUnread(data.unread)
      setUnreadNotifications(data.unread)
    } catch {
      setItems([])
      setUnread(0)
    } finally {
      setLoading(false)
    }
  }, [setUnreadNotifications])

  useEffect(() => {
    void load()
  }, [load])

  const markAll = async () => {
    setMarkingAll(true)
    try {
      await api('/api/notifications', { method: 'PATCH', body: { all: true } })
      setItems((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnread(0)
      setUnreadNotifications(0)
    } finally {
      setMarkingAll(false)
    }
  }

  const markOne = async (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    setUnread((u) => {
      const next = Math.max(0, u - 1)
      setUnreadNotifications(next)
      return next
    })
    try {
      await api('/api/notifications', { method: 'PATCH', body: { id } })
    } catch {
      void load()
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">Уведомления</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {unread > 0 ? `Непрочитанных: ${unread}` : 'Все уведомления прочитаны'}
          </p>
        </div>
        <Button
          variant="outline"
          className="h-11 border-border text-primary hover:bg-primary-soft hover:text-primary"
          onClick={() => void markAll()}
          disabled={markingAll || unread === 0}
          aria-label="Отметить все прочитанными"
        >
          <CheckCheck className="h-4 w-4" />
          {markingAll ? 'Отмечаем…' : 'Отметить все прочитанными'}
        </Button>
      </div>

      {loading ? (
        <div className="mt-6 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed bg-card px-6 py-16 text-center">
          <Bell className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden />
          <p className="mt-3 font-medium text-foreground">Пока нет уведомлений</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Здесь появятся новости о заказах, оплатах и заявках.
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => {
                  if (!n.read) void markOne(n.id)
                }}
                aria-label={`${n.title}. ${n.read ? 'Прочитано' : 'Отметить прочитанным'}`}
                className={`block w-full rounded-xl border p-4 text-left transition-colors ${
                  n.read ? 'border-border bg-card' : 'border-warning/40 bg-warning/10 hover:bg-warning/20'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className={`font-semibold ${n.read ? 'text-foreground' : 'text-foreground'}`}>
                    {n.title}
                  </p>
                  {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{n.text}</p>
                <p className="mt-2 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
