# Task 3 — Product Card Redesign (work record)

Agent: product-card-agent
Date: 2026-11-29

## Что сделано
- Переработан `src/components/product-card.tsx` под макет владельца:
  - квадратное фото (aspect-square) с hover-зумом и rounded-t (карточка overflow-hidden rounded-xl);
  - бейдж слева сверху: «Хит» (ordersCount >= 15) или «Новинка» (createdAt в пределах 14 дней);
  - кнопка «сердечко» справа сверху (переключение избранного, stopPropagation);
  - тело карточки p-3: заголовок (font-semibold, line-clamp-1), строка «Кондитерская «X»» (+ « · проверен»), рейтинг «★ 4.9 (124)» (BadgeStar + formatRating), строка характеристик «1,2 кг • 16 порц.» (вес через ru-RU локаль с запятой), жирная цена text-lg («от …» при priceMaxKopecks);
  - полноширинная кнопка «В корзину» (h-10, rounded-lg, bg-primary hover:bg-primary-hover) с состоянием «Добавляем…»;
  - вся карточка кликабельна: navigate на product; role="button", tabIndex, onKeyDown Enter; hover:-translate-y-0.5 hover:shadow-md сохранены.
- Добавлено опциональное поле `createdAt?: string | null` в `Product` в `src/types.ts` (API уже возвращает createdAt через include — проверено в Prisma-логе и /api/catalog/route.ts).

## Использованные API-контракты (реальные, существующие)
- `POST /api/cart` body `{ productId, qty: 1 }` → `{ ok: true }`; 401 для гостя → toast.info('Войдите, чтобы добавить в корзину') + navigate({ name: 'auth', mode: 'login' }). Контракт совпадает с product-view.
- `POST /api/favorites` body `{ productId }` (toggle) → `{ favorited: boolean }`; 401 для гостя → toast + auth. Контракт совпадает с product-view.

## Изменённые файлы
- src/components/product-card.tsx (переписан)
- src/types.ts (добавлено createdAt?: string | null в Product)

## Проверки
- `bun run lint` — без ошибок.
- dev-сервер: GET / 200, компиляция успешна, /api/catalog отдаёт createdAt.

## Ограничения
- Начальное состояние «сердечка» — пустое (не заполненное), т.к. список избранного не запрашивается на каждую карточку (нет массового endpoint с состоянием по productId); при клике состояние берётся из ответа toggle API.
- Диаметра в модели Product нет, поэтому spec-строка: вес • порции (fallback: срок изготовления).
