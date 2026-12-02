import type { MetadataRoute } from 'next'

/**
 * Публичные страницы сборки. Приложение работает по одному роуту (SPA-навигация),
 * поэтому canonical-URL один; разделы перечислены с якорями для поисковых
 * подсказок. При появлении полноценных URL-роутов расширить список
 * динамическими датами из БД (Product.updatedAt и т.п.).
 */
const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://conditera.ru'

export default function sitemap(): MetadataRoute.Sitemap {
  const sections = [
    '',                 // главная
    'catalog',
    'masters',
    'builder',
    'recipes',
    'promotions',
    'ready-made',
    'tenders',
    'decor-shop',
    'services-shop',
    'supplier-shop',
    'certificates',
    'lessons',
    'help',
    'about',
  ]
  const lastModified = new Date()

  return sections.map((path) => ({
    url: `${BASE_URL}/${path}`.replace(/\/$/, path === '' ? '/' : ''),
    lastModified,
    changeFrequency: path === '' ? 'daily' : 'weekly',
    priority: path === '' ? 1 : 0.7,
  }))
}
