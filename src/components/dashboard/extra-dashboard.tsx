'use client'

// ============ ХАБ РАСШИРЕННЫХ РОЛЕЙ (dashboard-extra) ============
// Покрывает роли, у которых ещё нет собственного кабинета (SUPPLIER,
// COURIER, MODERATOR, SUPPORT и др.): описание роли, что доступно сейчас,
// и дорожная карта всех ролей платформы. Канон: roles-cabinets-additions.

import { Bell, HelpCircle, LayoutDashboard, ShoppingBag } from 'lucide-react'
import { useApp } from '@/lib/store'
import {
  ROLE_GROUP_LABELS,
  ROLE_REGISTRY,
  ROLE_STATUS_LABELS,
  ROLES,
  type RoleGroup,
} from '@/lib/roles'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DashboardShell } from '@/components/dashboard/shared'

const GROUP_ORDER: RoleGroup[] = ['base', 'moderation', 'extended', 'niche', 'service']

const AVAILABLE_ACTIONS = [
  { label: 'Каталог и кондитеры', icon: ShoppingBag, view: { name: 'catalog' } as const },
  { label: 'Уведомления', icon: Bell, view: { name: 'notifications' } as const },
  { label: 'Помощь и поддержка', icon: HelpCircle, view: { name: 'help' } as const },
]

export function ExtraDashboard() {
  const { user, navigate } = useApp()
  if (!user) return null

  const def = ROLE_REGISTRY[user.role]

  return (
    <DashboardShell role={user.role} title="Кабинет роли" icon={LayoutDashboard}>
      <div className="space-y-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold">{def.label}</p>
              <Badge variant="secondary">{ROLE_STATUS_LABELS[def.status]}</Badge>
              <Badge variant="outline">{ROLE_GROUP_LABELS[def.group]}</Badge>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{def.description}</p>
            {def.status !== 'implemented' && (
              <p className="mt-3 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
                Специализированные разделы этой роли появятся по мере развития платформы (см. дорожную карту ниже).
                Сейчас доступны общие разделы маркетплейса.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {AVAILABLE_ACTIONS.map((a) => (
                <Button key={a.label} variant="outline" size="sm" onClick={() => navigate(a.view)}>
                  <a.icon className="mr-1.5 h-4 w-4" /> {a.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Дорожная карта ролей платформы</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {GROUP_ORDER.map((group) => {
              const roles = ROLES.map((r) => ROLE_REGISTRY[r]).filter((r) => r.group === group)
              return (
                <div key={group}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {ROLE_GROUP_LABELS[group]}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {roles.map((r) => (
                      <div
                        key={r.id}
                        className={`rounded-lg border px-3 py-2 ${r.id === user.role ? 'border-primary/50 bg-primary/5' : ''}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{r.label}</span>
                          <Badge
                            variant={r.status === 'implemented' ? 'default' : 'secondary'}
                            className="ml-auto shrink-0 text-[10px]"
                          >
                            {ROLE_STATUS_LABELS[r.status]}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  )
}
