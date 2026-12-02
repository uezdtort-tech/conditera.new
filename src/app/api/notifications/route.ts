import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireUser, handleApiError } from '@/lib/auth'

export async function GET() {
  try {
    const user = await requireUser()
    const notifications = await db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    const unread = await db.notification.count({ where: { userId: user.id, read: false } })
    return NextResponse.json({ notifications, unread })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser()
    const data = z.object({ id: z.string().optional(), all: z.boolean().optional() }).parse(await request.json())
    if (data.all) {
      await db.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } })
    } else if (data.id) {
      const n = await db.notification.findUnique({ where: { id: data.id } })
      if (n && n.userId === user.id) await db.notification.update({ where: { id: data.id }, data: { read: true } })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    const { error: message, status } = handleApiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}
