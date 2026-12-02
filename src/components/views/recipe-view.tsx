'use client'

import { Clock, Users, BarChart3, Lightbulb, ArrowLeft, PackageSearch } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/store'
import { recipes } from '@/lib/content/recipes'

export function RecipeView({ recipeId }: { recipeId: string }) {
  const { navigate } = useApp()
  const recipe = recipes.find((r) => r.id === recipeId)

  if (!recipe) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16">
        <section aria-label="Рецепт не найден" className="mx-auto max-w-md text-center">
          <PackageSearch className="mx-auto h-12 w-12 text-muted-foreground" aria-hidden />
          <h1 className="font-display mt-4 text-2xl font-bold text-foreground">Рецепт не найден</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Возможно, рецепт был перемещён или удалён. Выберите другой из раздела «Рецепты».
          </p>
          <Button
            className="mt-6 min-h-11 bg-primary hover:bg-primary-hover"
            onClick={() => navigate({ name: 'recipes' })}
          >
            <ArrowLeft className="h-4 w-4" /> Все рецепты
          </Button>
        </section>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section aria-label="Шапка рецепта">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="border-transparent bg-primary text-white">{recipe.category}</Badge>
          <Badge variant="outline" className="border-border text-muted-foreground">
            <BarChart3 className="h-3 w-3" aria-hidden /> {recipe.difficulty}
          </Badge>
          <Badge variant="outline" className="border-border text-muted-foreground">
            <Clock className="h-3 w-3" aria-hidden /> {recipe.timeMinutes} мин
          </Badge>
          <Badge variant="outline" className="border-border text-muted-foreground">
            <Users className="h-3 w-3" aria-hidden /> {recipe.servings} порций
          </Badge>
        </div>
        <h1 className="font-display mt-4 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {recipe.title}
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{recipe.description}</p>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-label="Ингредиенты" className="rounded-xl border bg-card p-6">
          <h2 className="font-display text-xl font-bold text-foreground">Ингредиенты</h2>
          <ul className="mt-4 divide-y divide-border">
            {recipe.ingredients.map((ing) => (
              <li key={ing.name} className="flex items-baseline justify-between gap-3 py-2.5">
                <span className="text-sm text-foreground">{ing.name}</span>
                <span className="shrink-0 text-sm font-medium text-amber-600">{ing.amount}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Пошаговый рецепт">
          <h2 className="font-display text-xl font-bold text-foreground">Приготовление</h2>
          <ol className="mt-4 space-y-4">
            {recipe.steps.map((step, i) => (
              <li key={i} className="flex gap-4 rounded-xl border bg-card p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <p className="text-sm leading-relaxed text-foreground">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {recipe.tip && (
        <section aria-label="Совет редакции" className="mt-8">
          <Alert className="border-amber-600/40 bg-card text-foreground">
            <Lightbulb className="text-amber-600" aria-hidden />
            <AlertTitle>Совет редакции</AlertTitle>
            <AlertDescription>{recipe.tip}</AlertDescription>
          </Alert>
        </section>
      )}

      <section
        aria-label="Заказать недостающее"
        className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <h2 className="font-display text-xl font-bold">Готовишь по этому рецепту?</h2>
          <p className="mt-2 text-sm text-white/80">
            Закажи недостающее у поставщиков: мука, шоколад, пюре и упаковка — оптом и в розницу.
          </p>
        </div>
        <Button
          size="lg"
          className="min-h-11 w-fit shrink-0 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
          onClick={() => navigate({ name: 'supplier-shop' })}
        >
          Магазин поставщиков
        </Button>
      </section>

      <div className="mt-8">
        <Button
          variant="outline"
          className="min-h-11 border-border px-6 text-primary hover:bg-primary-soft hover:text-primary"
          onClick={() => navigate({ name: 'recipes' })}
        >
          <ArrowLeft className="h-4 w-4" /> Все рецепты
        </Button>
      </div>
    </div>
  )
}
