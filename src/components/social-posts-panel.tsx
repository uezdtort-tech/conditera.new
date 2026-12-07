'use client'

// Панель публикаций в соцсети для кабинета: список карточек автора, создание
// новой карточки (конвейер: карточка → согласование администратора → публикация)
// и привязка Telegram-аккаунта для уведомлений.

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, ApiClientError, formatDateTime } from '@/lib/api-client'
import type { SocialPostInfo } from '@/types'

const STATUS_LABEL: Record<string, { text: string; className: string }> = {
  DRAFT: { text: 'Черновик', className: 'bg-muted text-muted-foreground' },
  ON_REVIEW: { text: 'На согласовании', className: 'bg-amber-100 text-amber-800' },
  APPROVED: { text: 'Согласована', className: 'bg-green-100 text-green-800' },
  REJECTED: { text: 'Отклонена', className: 'bg-red-100 text-red-700' },
  SCHEDULED: { text: 'Запланирована', className: 'bg-blue-100 text-blue-800' },
  PUBLISHED: { text: 'Опубликована', className: 'bg-primary/10 text-primary' },
}

const CHANNEL_LABEL: Record<string, string> = { VK: 'ВКонтакте', TELEGRAM: 'Telegram' }

export function SocialPostsPanel() {
  const [posts, setPosts] = useState<SocialPostInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [caption, setCaption] = useState('')
  const [mediaUrl, setMediaUrl] = useState('')
  const [channels, setChannels] = useState<string[]>(['VK', 'TELEGRAM'])
  const [tg, setTg] = useState<{ linked: boolean; chatId: string | null; botUsername: string | null } | null>(null)
  const [linkCode, setLinkCode] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await api<{ posts: SocialPostInfo[] }>('/api/social-posts')
      setPosts(data.posts)
    } catch {
      // тихо
    } finally {
      setLoading(false)
    }
  }, [])

  const loadTg = useCallback(async () => {
    try {
      setTg(await api('/api/telegram/link'))
    } catch {
      setTg(null)
    }
  }, [])

  useEffect(() => {
    void load()
    void loadTg()
  }, [load, loadTg])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!caption.trim() || channels.length === 0) return
    setCreating(true)
    try {
      await api('/api/social-posts', {
        method: 'POST',
        body: {
          targetType: 'CUSTOM',
          caption: caption.trim(),
          mediaUrl: mediaUrl.trim() || undefined,
          channels,
        },
      })
      setCaption('')
      setMediaUrl('')
      toast.success('Карточка отправлена на согласование администратору')
      await load()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось создать карточку')
    } finally {
      setCreating(false)
    }
  }

  const makeCode = async () => {
    try {
      const data = await api<{ code: string }>('/api/telegram/link', { method: 'POST' })
      setLinkCode(data.code)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось выдать код')
    }
  }

  const toggleChannel = (ch: string) =>
    setChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]))

  return (
    <div className="space-y-5">
      {/* форма создания карточки */}
      <form onSubmit={create} className="space-y-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">Новая карточка публикации</h3>
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Текст поста: что публикуем, условия, хэштеги…"
          rows={4}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <Input
          value={mediaUrl}
          onChange={(e) => setMediaUrl(e.target.value)}
          placeholder="Ссылка на изображение карточки (необязательно)"
        />
        <div className="flex flex-wrap items-center gap-3">
          {['VK', 'TELEGRAM'].map((ch) => (
            <label key={ch} className="flex items-center gap-1.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={channels.includes(ch)}
                onChange={() => toggleChannel(ch)}
                className="accent-primary"
              />
              {CHANNEL_LABEL[ch]}
            </label>
          ))}
        </div>
        <Button type="submit" disabled={creating || !caption.trim() || channels.length === 0} className="bg-primary hover:bg-primary-hover">
          {creating ? 'Отправляю…' : 'Отправить на согласование'}
        </Button>
        <p className="text-xs text-muted-foreground">
          После согласования администратором карточка будет опубликована в выбранных каналах.
        </p>
      </form>

      {/* привязка Telegram */}
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">Уведомления в Telegram</h3>
        {tg?.linked ? (
          <p className="mt-2 text-sm text-foreground">
            Аккаунт привязан (чат <code className="rounded bg-muted px-1">{tg.chatId}</code>).
            Уведомления приходят и сюда, и в приложение.
          </p>
        ) : (
          <div className="mt-2 space-y-2 text-sm text-muted-foreground">
            <p>Привяжите Telegram — уведомления о заказах, заявках и сообщениях будут приходить в мессенджер.</p>
            <Button type="button" variant="outline" onClick={makeCode}>
              Получить код привязки
            </Button>
            {linkCode && (
              <p className="text-foreground">
                Отправьте боту {tg?.botUsername ? `@${tg.botUsername}` : 'Conditera'} команду:{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">/start {linkCode}</code> (код живёт 15 минут)
              </p>
            )}
          </div>
        )}
      </div>

      {/* список карточек автора */}
      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : posts.length === 0 ? (
        <p className="py-6 text-center text-sm italic text-muted-foreground">
          Публикаций пока нет — создайте первую карточку выше.
        </p>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => {
            const st = STATUS_LABEL[p.status] ?? { text: p.status, className: 'bg-muted text-muted-foreground' }
            const urls = p.externalUrls ?? {}
            return (
              <div key={p.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st.className}`}>{st.text}</span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(p.createdAt)}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">{p.caption}</p>
                {p.mediaUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.mediaUrl} alt="Карточка" className="mt-2 max-h-40 rounded-lg border border-border object-cover" />
                )}
                <p className="mt-2 text-xs text-muted-foreground">Каналы: {p.channels.map((c) => CHANNEL_LABEL[c] ?? c).join(', ')}</p>
                {p.reviewComment && <p className="mt-1 text-xs text-red-700">Замечание: {p.reviewComment}</p>}
                {Object.keys(urls).length > 0 && (
                  <p className="mt-1 text-xs text-primary">
                    Опубликовано: {Object.entries(urls).map(([ch, url]) => (
                      <a key={ch} href={url} target="_blank" rel="noreferrer" className="underline">{CHANNEL_LABEL[ch] ?? ch}</a>
                    )).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, ', ', el] : [el]), [])}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
