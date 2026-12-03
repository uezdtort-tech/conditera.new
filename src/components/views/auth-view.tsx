'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { api, ApiClientError } from '@/lib/api-client'
import { SocialAuthButtons } from '@/components/social-auth-buttons'
import { useApp } from '@/lib/store'
import { postAuthDestination } from '@/lib/roles'
import type { AuthUser } from '@/types'

export function AuthView({ mode }: { mode?: 'login' | 'register' }) {
  const { navigate, setUser, loadUser } = useApp()
  const [tab, setTab] = useState<'login' | 'register'>(mode ?? 'login')
  const [loading, setLoading] = useState(false)

  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [regForm, setRegForm] = useState({
    name: '', email: '', password: '', phone: '', city: '', role: 'BUYER' as 'BUYER' | 'CONFECTIONER',
  })
  const [pdnConsent, setPdnConsent] = useState(false)

  const doLogin = async (
    e: React.FormEvent | null,
    emailOverride?: string,
    passwordOverride?: string,
  ) => {
    if (e) e.preventDefault()
    setLoading(true)
    try {
      const body = {
        email: emailOverride ?? loginForm.email,
        password: passwordOverride ?? loginForm.password,
      }
      const data = await api<{ user: AuthUser }>('/api/auth/login', { method: 'POST', body })
      setUser(data.user)
      await loadUser()
      toast.success(`С возвращением, ${data.user.name}!`)
      navigate({ name: postAuthDestination(data.user.role) })
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось войти')
    } finally {
      setLoading(false)
    }
  }

  const doRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pdnConsent) {
      toast.error('Для регистрации необходимо согласие на обработку персональных данных')
      return
    }
    setLoading(true)
    try {
      const data = await api<{ user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: { ...regForm, pdnConsent: true },
      })
      setUser(data.user)
      await loadUser()
      toast.success('Аккаунт создан. Добро пожаловать!')
      navigate({ name: postAuthDestination(data.user.role) })
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Не удалось зарегистрироваться')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 grid grid-cols-2 gap-2 rounded-full bg-muted p-1">
        <button
          onClick={() => setTab('login')}
          className={`rounded-full py-2 text-sm font-medium transition-colors ${tab === 'login' ? 'bg-card shadow text-foreground' : 'text-muted-foreground'}`}
        >
          Вход
        </button>
        <button
          onClick={() => setTab('register')}
          className={`rounded-full py-2 text-sm font-medium transition-colors ${tab === 'register' ? 'bg-card shadow text-foreground' : 'text-muted-foreground'}`}
        >
          Регистрация
        </button>
      </div>

      {tab === 'login' ? (
        <Card>
          <CardHeader>
            <CardTitle>Вход в аккаунт</CardTitle>
            <CardDescription>У каждого человека — свой аккаунт. Общие аккаунты запрещены.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={doLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="login-email">Email</Label>
                <Input id="login-email" type="email" required value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })} placeholder="you@example.ru" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-password">Пароль</Label>
                <Input id="login-password" type="password" required value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} placeholder="••••••••" />
              </div>
              <Button type="submit" disabled={loading} className="w-full bg-primary hover:bg-primary-hover">
                {loading ? 'Входим…' : 'Войти'}
              </Button>
            </form>
            <SocialAuthButtons disabled={loading} />
            <div className="mt-4 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-muted-foreground">Демо-аккаунты — вход в один клик:</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { label: 'Покупатель', email: 'buyer@conditera.ru', password: 'buyer12345' },
                  { label: 'Кондитер', email: 'anna@conditera.ru', password: 'conditera123' },
                  { label: 'Админ', email: 'admin@conditera.ru', password: 'admin12345' },
                  { label: 'Поддержка', email: 'support@conditera.ru', password: 'support12345' },
                  { label: 'Курьер', email: 'courier@conditera.ru', password: 'courier12345' },
                ].map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setLoginForm({ email: acc.email, password: acc.password })
                      void doLogin(null, acc.email, acc.password)
                    }}
                    className="rounded-lg border bg-card px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-50"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
              <p className="mt-2">Пароли: buyer12345 / conditera123 / admin12345 / support12345 / courier12345</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Создать аккаунт</CardTitle>
            <CardDescription>Персональная учётная запись — роли и права выдаются сервером.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={doRegister} className="space-y-4">
              <div className="space-y-2">
                <Label>Я хочу</Label>
                <RadioGroup value={regForm.role} onValueChange={(v) => setRegForm({ ...regForm, role: v as 'BUYER' | 'CONFECTIONER' })} className="flex gap-4">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="BUYER" id="role-buyer" />
                    <Label htmlFor="role-buyer" className="font-normal">Заказывать изделия</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="CONFECTIONER" id="role-master" />
                    <Label htmlFor="role-master" className="font-normal">Принимать заказы</Label>
                  </div>
                </RadioGroup>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-name">Имя {regForm.role === 'CONFECTIONER' ? '(или название студии)' : ''}</Label>
                <Input id="reg-name" required value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} placeholder={regForm.role === 'CONFECTIONER' ? 'Кондитерская «…»' : 'Иван Иванов'} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-email">Email</Label>
                <Input id="reg-email" type="email" required value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-password">Пароль (не менее 8 символов)</Label>
                <Input id="reg-password" type="password" required minLength={8} value={regForm.password}
                  onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="reg-phone">Телефон</Label>
                  <Input id="reg-phone" value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} placeholder="+7 …" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-city">Город</Label>
                  <Input id="reg-city" value={regForm.city}
                    onChange={(e) => setRegForm({ ...regForm, city: e.target.value })} placeholder="Москва" />
                </div>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <label htmlFor="reg-pdn-consent" className="flex cursor-pointer items-start gap-2.5">
                  <Checkbox
                    id="reg-pdn-consent"
                    checked={pdnConsent}
                    onCheckedChange={(v) => setPdnConsent(v === true)}
                    className="mt-0.5"
                  />
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Я согласен(на) с{' '}
                    <button
                      type="button"
                      onClick={() => navigate({ name: 'legal', doc: 'offer' })}
                      className="text-primary hover:underline"
                    >
                      Публичной офертой
                    </button>{' '}
                    и даю{' '}
                    <button
                      type="button"
                      onClick={() => navigate({ name: 'legal', doc: 'consent' })}
                      className="text-primary hover:underline"
                    >
                      согласие на обработку персональных данных
                    </button>{' '}
                    согласно{' '}
                    <button
                      type="button"
                      onClick={() => navigate({ name: 'legal', doc: 'privacy' })}
                      className="text-primary hover:underline"
                    >
                      Политике конфиденциальности
                    </button>
                    .
                  </span>
                </label>
              </div>
              <Button type="submit" disabled={loading || !pdnConsent} className="w-full bg-primary hover:bg-primary-hover">
                {loading ? 'Создаём аккаунт…' : 'Зарегистрироваться'}
              </Button>
            </form>
            <SocialAuthButtons disabled={loading} />
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Нажимая кнопку социальной сети, вы принимаете{' '}
              <button
                type="button"
                onClick={() => navigate({ name: 'legal', doc: 'offer' })}
                className="text-primary hover:underline"
              >
                условия Оферты
              </button>{' '}
              и{' '}
              <button
                type="button"
                onClick={() => navigate({ name: 'legal', doc: 'consent' })}
                className="text-primary hover:underline"
              >
                согласие на обработку ПДн
              </button>
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
