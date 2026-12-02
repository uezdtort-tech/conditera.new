'use client'

// ============ РОУТЕР КАБИНЕТОВ ============
// Выбирает кабинет по первичной роли пользователя (канон:
// dashboardViewByRole). view: { name: 'dashboard', tab? } в store.

import { useApp } from '@/lib/store'
import { dashboardViewByRole } from '@/lib/roles'
import { Skeleton } from '@/components/ui/skeleton'
import { CabinetLoginGate } from '@/components/dashboard/shared'
import { BuyerDashboard } from '@/components/dashboard/buyer-dashboard'
import { AdminDashboard } from '@/components/dashboard/admin-dashboard'
import { ExtraDashboard } from '@/components/dashboard/extra-dashboard'
import { CabinetView } from '@/components/views/cabinet-view'

export function DashboardRouter({ tab }: { tab?: string }) {
  const { user, userLoaded } = useApp()

  if (!userLoaded) {
    return (
      <section className="mx-auto w-full max-w-6xl px-4 py-8" aria-label="Загрузка кабинета">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </section>
    )
  }

  if (!user) {
    return (
      <CabinetLoginGate
        title="Кабинет доступен после входа"
        description="Авторизуйтесь, чтобы открыть персональный кабинет вашей роли."
      />
    )
  }

  const dashboard = dashboardViewByRole(user.role)

  switch (dashboard) {
    case 'dashboard-buyer':
      return <BuyerDashboard />
    case 'dashboard-confectioner':
      return <CabinetView initialTab={tab} key={tab ?? 'main'} />
    case 'dashboard-admin':
      return <AdminDashboard />
    case 'dashboard-extra':
      return <ExtraDashboard />
    default:
      return (
        <CabinetLoginGate
          title={`Кабинет для роли «${user.role}» не предусмотрен`}
          description="Эта учётная запись — сервисная или гостевая. Если вы считаете это ошибкой, обратитесь в поддержку."
        />
      )
  }
}
