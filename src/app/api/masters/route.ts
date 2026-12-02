import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  const masters = await db.user.findMany({
    where: { role: 'CONFECTIONER', profile: { isNot: null } },
    select: {
      id: true, name: true, city: true,
      profile: { select: { displayName: true, city: true, verified: true, ratingAvg: true, ratingCount: true, ordersDone: true, about: true, avatarUrl: true, deliveryRadiusKm: true } },
    },
  })
  return NextResponse.json({ masters })
}
