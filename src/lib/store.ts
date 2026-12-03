'use client'

import { create } from 'zustand'
import { api } from './api-client'
import type { AuthUser } from '@/types'

export type View =
  | { name: 'home' }
  | { name: 'catalog'; category?: string; q?: string; confectionerId?: string; confectionerName?: string }
  | { name: 'product'; productId: string }
  | { name: 'builder' }
  | { name: 'cart' }
  | { name: 'checkout' }
  | { name: 'orders' }
  | { name: 'order'; orderId: string }
  | { name: 'requests' }
  | { name: 'request'; requestId: string }
  | { name: 'cabinet'; tab?: string }
  | { name: 'dashboard'; tab?: string }
  | { name: 'auth'; mode?: 'login' | 'register' }
  | { name: 'notifications' }
  | { name: 'favorites' }
  | { name: 'masters' }
  | { name: 'master'; masterId: string }
  | { name: 'recipes' }
  | { name: 'recipe'; recipeId: string }
  | { name: 'promotions' }
  | { name: 'ready-made' }
  | { name: 'tenders' }
  | { name: 'decor-shop' }
  | { name: 'services-shop' }
  | { name: 'supplier-shop' }
  | { name: 'certificates' }
  | { name: 'lessons' }
  | { name: 'help' }
  | { name: 'about' }
  | { name: 'legal'; doc?: 'offer' | 'privacy' | 'consent' }

interface AppState {
  view: View
  user: AuthUser | null
  userLoaded: boolean
  cartCount: number
  unreadNotifications: number
  navigate: (view: View) => void
  loadUser: () => Promise<void>
  setUser: (user: AuthUser | null) => void
  setCartCount: (n: number) => void
  setUnreadNotifications: (n: number) => void
  refreshCart: () => Promise<void>
  logout: () => Promise<void>
}

export const useApp = create<AppState>((set, get) => ({
  view: { name: 'home' },
  user: null,
  userLoaded: false,
  cartCount: 0,
  unreadNotifications: 0,
  navigate: (view) => {
    set({ view })
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  },
  setUser: (user) => set({ user }),
  setCartCount: (cartCount) => set({ cartCount }),
  setUnreadNotifications: (unreadNotifications) => set({ unreadNotifications }),
  loadUser: async () => {
    try {
      const data = await api<{ user: AuthUser | null; unreadNotifications: number }>('/api/auth/me')
      set({ user: data.user, userLoaded: true, unreadNotifications: data.unreadNotifications ?? 0 })
      if (data.user) {
        get().refreshCart()
      }
    } catch {
      set({ user: null, userLoaded: true })
    }
  },
  refreshCart: async () => {
    try {
      const data = await api<{ items: unknown[] }>('/api/cart')
      set({ cartCount: data.items.length })
    } catch {
      set({ cartCount: 0 })
    }
  },
  logout: async () => {
    await api('/api/auth/logout', { method: 'POST' })
    set({ user: null, cartCount: 0, unreadNotifications: 0 })
    get().navigate({ name: 'home' })
  },
}))
