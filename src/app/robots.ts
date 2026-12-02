import type { MetadataRoute } from 'next'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://conditera.ru'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Личные кабинеты и служебные экраны не индексируем
        disallow: ['/api/', '/cabinet', '/checkout', '/orders', '/order', '/requests', '/request', '/notifications', '/auth'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  }
}
