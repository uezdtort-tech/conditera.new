import { NextRequest, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/auth'
import {
  runAbandonedCart,
  runDigest,
  runBonusBurn,
  runBackup,
  runScheduledPosts,
  type JobSummary,
} from '@/lib/scheduler'

// Точка входа планировщика (ТЗ §7.11). Вызывается внешним pg_cron/раннером
// с заголовком x-cron-secret: CRON_SECRET. Без настроенного секрета задачи закрыты.

const JOBS: Record<string, () => Promise<JobSummary>> = {
  'abandoned-cart': runAbandonedCart,
  digest: runDigest,
  'bonus-burn': runBonusBurn,
  backup: runBackup,
  'scheduled-posts': runScheduledPosts,
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ job: string }> }) {
  try {
    const secret = process.env.CRON_SECRET
    if (!secret || !secret.trim()) {
      return NextResponse.json({ error: 'CRON_SECRET не настроен — cron-задачи закрыты' }, { status: 403 })
    }
    if (request.headers.get('x-cron-secret') !== secret) {
      return NextResponse.json({ error: 'Неверный секрет планировщика' }, { status: 403 })
    }

    const { job } = await params
    const runner = JOBS[job]
    if (!runner) {
      return NextResponse.json({ error: `Неизвестная задача: ${job}. Доступны: ${Object.keys(JOBS).join(', ')}` }, { status: 404 })
    }

    const summary = await runner()
    return NextResponse.json({ ok: true, ...summary })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

// список задач — для мониторинга и настройки внешнего планировщика
export async function GET() {
  return NextResponse.json({
    jobs: Object.keys(JOBS),
    schedule: {
      'abandoned-cart': 'каждый час',
      digest: '9:00 MSK',
      'bonus-burn': 'полночь',
      backup: '3:00 MSK',
      'scheduled-posts': 'каждые 15 минут',
    },
    configured: Boolean(process.env.CRON_SECRET?.trim()),
  })
}
