'use client'

import { useState } from 'react'
import { Clock, Users, BarChart3 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'
import { recipes, recipeDisclaimer, type RecipeCategory } from '@/lib/content/recipes'

const categories: Array<RecipeCategory | 'Все'> = ['Все', 'Классика', 'Авторские', 'Видеорецепты', 'Для новичков', 'Для профи']

export function RecipesView() {
  const { navigate } = useApp()
  const [active, setActive] = useState<RecipeCategory | 'Все'>('Все')

  const filtered = active === 'Все' ? recipes : recipes.filter((r) => r.category === active)

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Рецепты — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Блог платформы</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">Рецепты</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Проверенные рецептуры от редакции «Уездного кондитера»: от первого пряника до зеркальной глазури.
          Каждый рецепт размечен по времени, сложности и выходу порций.
        </p>
      </section>

      <section aria-label="Фильтр по категориям" className="mt-8">
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Button
              key={c}
              size="sm"
              variant="outline"
              aria-pressed={active === c}
              className={
                'min-h-11 rounded-full px-5 ' +
                (active === c
                  ? 'border-transparent bg-primary text-white hover:bg-primary-hover'
                  : 'border-border bg-card text-foreground hover:bg-muted hover:text-foreground')
              }
              onClick={() => setActive(c)}
            >
              {c}
            </Button>
          ))}
        </div>
      </section>

      <section aria-label="Список рецептов" className="mt-8">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => (
            <article
              key={r.id}
              className="flex flex-col rounded-xl border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-transparent bg-primary text-white">{r.category}</Badge>
                <Badge variant="outline" className="border-border text-muted-foreground">
                  <BarChart3 className="h-3 w-3" aria-hidden /> {r.difficulty}
                </Badge>
              </div>
              <h2 className="font-display mt-3 text-xl font-bold text-foreground">{r.title}</h2>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>
              <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden />
                  {r.timeMinutes} мин
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-amber-600" aria-hidden />
                  {r.servings} порц.
                </span>
              </div>
              <Button
                variant="outline"
                className="mt-4 w-full min-h-11 border-border text-primary hover:bg-primary-soft hover:text-primary"
                onClick={() => navigate({ name: 'recipe', recipeId: r.id })}
              >
                Читать рецепт
              </Button>
            </article>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
            В этой категории пока нет рецептов — загляните в другие.
          </p>
        )}
      </section>

      <p className="mt-10 rounded-lg border border-dashed border-border bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
        {recipeDisclaimer}
      </p>
    </div>
  )
}
