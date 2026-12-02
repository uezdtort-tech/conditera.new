import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ user: null })
  const unread = await db.notification.count({ where: { userId: user.id, read: false } })
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      city: user.city,
      role: user.role,
      profile: user.profile,
    },
    unreadNotifications: unread,
  })
}
