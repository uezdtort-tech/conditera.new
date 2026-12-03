'use client'

import { useEffect } from 'react'
import { useApp } from '@/lib/store'
import { AppHeader } from '@/components/app-header'
import { AppFooter } from '@/components/app-footer'
import { HomeView } from '@/components/views/home-view'
import { CatalogView } from '@/components/views/catalog-view'
import { ProductView } from '@/components/views/product-view'
import { BuilderView } from '@/components/views/builder-view'
import { CartView } from '@/components/views/cart-view'
import { CheckoutView } from '@/components/views/checkout-view'
import { OrdersView } from '@/components/views/orders-view'
import { OrderView } from '@/components/views/order-view'
import { RequestsView } from '@/components/views/requests-view'
import { RequestView } from '@/components/views/request-view'
import { CabinetView } from '@/components/views/cabinet-view'
import { DashboardRouter } from '@/components/dashboard/dashboard-router'
import { AuthView } from '@/components/views/auth-view'
import { NotificationsView } from '@/components/views/notifications-view'
import { FavoritesView } from '@/components/views/favorites-view'
import { MastersView } from '@/components/views/masters-view'
import { MasterView } from '@/components/views/master-view'
import { RecipesView } from '@/components/views/recipes-view'
import { RecipeView } from '@/components/views/recipe-view'
import { PromotionsView } from '@/components/views/promotions-view'
import { ReadyMadeView } from '@/components/views/ready-made-view'
import { TendersView } from '@/components/views/tenders-view'
import { DecorShopView } from '@/components/views/decor-shop-view'
import { ServicesShopView } from '@/components/views/services-shop-view'
import { SupplierShopView } from '@/components/views/supplier-shop-view'
import { CertificatesView } from '@/components/views/certificates-view'
import { LessonsView } from '@/components/views/lessons-view'
import { HelpView } from '@/components/views/help-view'
import { AboutView } from '@/components/views/about-view'
import { LegalView } from '@/components/views/legal-view'

export default function Page() {
  const { view, loadUser } = useApp()

  // Сессия подгружается в фоне: рендер приложения НЕ блокируем.
  // SSR отдаёт разметку (шапка, футер, скелетоны) сразу, без ожидания JS.
  useEffect(() => {
    void loadUser()
  }, [loadUser])

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="flex-1">
        {view.name === 'home' && <HomeView />}
        {view.name === 'catalog' && <CatalogView key={`${view.category ?? ''}-${view.q ?? ''}-${view.confectionerId ?? ''}`} category={view.category} q={view.q} confectionerId={view.confectionerId} confectionerName={view.confectionerName} />}
        {view.name === 'product' && <ProductView key={view.productId} productId={view.productId} />}
        {view.name === 'builder' && <BuilderView />}
        {view.name === 'cart' && <CartView />}
        {view.name === 'checkout' && <CheckoutView />}
        {view.name === 'orders' && <OrdersView />}
        {view.name === 'order' && <OrderView key={view.orderId} orderId={view.orderId} />}
        {view.name === 'requests' && <RequestsView />}
        {view.name === 'request' && <RequestView key={view.requestId} requestId={view.requestId} />}
        {view.name === 'cabinet' && <CabinetView key={view.tab ?? 'main'} initialTab={view.tab} />}
        {view.name === 'dashboard' && <DashboardRouter key={view.tab ?? 'main'} tab={view.tab} />}
        {view.name === 'auth' && <AuthView key={view.mode ?? 'login'} mode={view.mode} />}
        {view.name === 'notifications' && <NotificationsView />}
        {view.name === 'favorites' && <FavoritesView />}
        {view.name === 'masters' && <MastersView />}
        {view.name === 'master' && <MasterView key={view.masterId} masterId={view.masterId} />}
        {view.name === 'recipes' && <RecipesView />}
        {view.name === 'recipe' && <RecipeView key={view.recipeId} recipeId={view.recipeId} />}
        {view.name === 'promotions' && <PromotionsView />}
        {view.name === 'ready-made' && <ReadyMadeView />}
        {view.name === 'tenders' && <TendersView />}
        {view.name === 'decor-shop' && <DecorShopView />}
        {view.name === 'services-shop' && <ServicesShopView />}
        {view.name === 'supplier-shop' && <SupplierShopView />}
        {view.name === 'certificates' && <CertificatesView />}
        {view.name === 'lessons' && <LessonsView />}
        {view.name === 'help' && <HelpView />}
        {view.name === 'about' && <AboutView />}
        {view.name === 'legal' && <LegalView key={view.doc ?? 'offer'} doc={view.doc} />}
      </main>
      <AppFooter />
    </div>
  )
}
