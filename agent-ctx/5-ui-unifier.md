# Task 5 — Унификация карточек «других магазинов» (декор / услуги / поставщики)

## Что сделано

Привёл карточки трёх seller-shop вьюх к единому стилю карточки товара маркетплейса
(эталон — `src/components/product-card.tsx`, обновлённый другим агентом: rounded-xl border
bg-card, картинка сверху с бейджем, font-semibold заголовок, мета-строки, жирная цена,
полноширинная бордовая кнопка h-10 bg-primary hover:bg-primary-hover).

### Файлы изменены

1. `src/components/views/services-shop-view.tsx`
   - Карточки услуг перестроены по анатомии product-card:
     - картинка aspect-square, overflow-hidden, hover zoom (group-hover:scale-105);
     - бейдж top-left («Хит» при ordersCount >= 15, «Новинка» при createdAt < 14 дней —
       те же константы, что в product-card);
     - заголовок font-semibold line-clamp-1;
     - мета-строка: категория · город;
     - рейтинг-строка: BadgeStar + formatRating (count);
     - спека-строка: «Рассчитано на N персон» / «Срок организации: N дн.»;
     - жирная цена text-lg font-bold, для диапазона — «от X ₽»;
     - полноширинная кнопка «Подробнее» (h-10, bg-primary/hover:bg-primary-hover) —
       существующее действие вьюхи: navigate на карточку товара (stopPropagation).
   - Добавлена a11y: role="button", tabIndex, Enter-навигация, focus-visible:outline-primary.
   - Эндпоинт не менялся: `GET /api/catalog?category={tab}&limit=24`.
2. `src/components/views/decor-shop-view.tsx`
   - Секционные карточки (товарных данных нет — раздел «наполняется поставщиками»)
     переведены на ту же карточную систему: верхняя зона bg-primary-soft с иконкой
     (аналог картинки), заголовок font-semibold, описание muted, спека-список,
     мета-строка «Раздел наполняется поставщиками», полноширинная кнопка
     «Стать поставщиком» → navigate({ name: 'auth', mode: 'register' }) (существующее
     действие вьюхи). Маркеры list-item переведены с amber-600 на text-primary (токены).
3. `src/components/views/supplier-shop-view.tsx`
   - Та же переработка секционных карточек, кнопка «Стать поставщиком» → register
     (существующее действие). Маркеры list-item → text-primary.

## Не трогал (по требованиям)
`product-card.tsx`, `masters-view.tsx`, `src/lib/*`, `src/app/api/*`, prisma.
API-вызовы/типы/фетчинг не менялись — только разметка и wiring существующих navigate.

## Замечания для следующих агентов
- `types.ts` содержит `Product.createdAt?: string | null` (добавлено ранее), бейдж
  «Новинка» в services работает от него.
- В decor/supplier нет товарных данных в БД (нет категорий декора/сырья в seed) —
  когда появятся категории и товары, секционные карточки стоит заменить на реальные
  item-карточки по образцу services-shop-view.
- Кнопки в нижних CTA-баннерах (bg-primary с белыми кнопками) не менялись сознательно —
  это не карточки.
