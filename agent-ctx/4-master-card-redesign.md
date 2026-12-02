# Task 4 — Redesign карточек кондитеров (masters-view)

## Файлы изменены
- `src/components/views/masters-view.tsx` (единственный файл; ничего больше не трогал)

## Что сделано
Карточка мастера в списке переделана под макет «Анна Смирнова»:
1. Баннер-полоса сверху (h-24 sm:h-28): `avatarUrl` как object-cover либо плейсхолдер `bg-primary-soft`; поверх — декоративная рукописная надпись «Вкусное здесь» (font-display italic; на фото — белая с drop-shadow, на плейсхолдере — text-primary/50).
2. Круглый аватар, перекрывающий баннер (`-mt-8`, border-4 border-card, shadow); при отсутствии — кружок с инициалами bg-primary.
3. Имя + BadgeCheck (verified, text-success).
4. Строка «★ {ratingAvg} ({ratingCount} отзыв/отзыва/отзывов)» (formatRating + русская плюрализация) и город с MapPin — в одну строку как в макете.
5. Чипсы (до 3, только честные данные): verified → «Проверен»; about упоминает «ручн» → «Ручная работа»; deliveryRadiusKm > 0 → «Доставка по городу». Стиль: rounded-full bg-primary-soft text-primary.
6. about — line-clamp-2.
7. Строка статистики снизу (border-t): «{ordersDone} заказ(ов/а)», «{radiusKm} км доставки», «мин. заказ {formatMoney}» — последние два только если поле пришло из API.
8. Ссылка «Подробнее о мастере →» (ArrowRight, group-hover:translate-x-0.5).
9. Вся карточка кликабельна: абсолютная кнопка inset-0 z-10 (a11y + клавиатура), navigate({ name: 'catalog', q: name }) — прежнее поведение сохранено.
10. Каркас карточки: rounded-2xl border bg-card overflow-hidden; скелетоны обновлены (h-80 rounded-2xl); пустое состояние и CTA — rounded-2xl. Только theme-токены, без raw hex.

Профиль-страница мастера внутри masters-view отсутствует (view рендерит только список, тип View не имеет 'master') — пункт «профиль» неприменим.

## API-контракт
- GET /api/masters → { masters: MasterBrief[] }, MasterBrief.profile select: displayName, city, verified, ratingAvg, ratingCount, ordersDone, about, avatarUrl, deliveryRadiusKm.
- ВАЖНО: API НЕ возвращает minOrderKopecks (маршрут не выбирает поле), поэтому чип «мин. заказ» сейчас не рендерится (защищено проверкой typeof === 'number'). Схема Prisma поле имеет — если владелец API добавит его в select, статистика появится сама.

## Подписка (Subscribe)
Эндпоинта follow/subscribe нет (grep по src — пусто), профиля мастера нет → кнопка «Подписаться» пропущена, API не выдумывал.

## Lint / TS
- `bun run lint` — 0 ошибок.
- `bunx tsc --noEmit` — в моём файле ошибок нет; оставшиеся ошибки — преждесуществующие в чужих файлах (examples/, skills/, src/lib/auth.ts headers(), api/orders/[id]/dispute — namespace Prisma). Не трогаю по ограничениям задачи.

## Открытые вопросы
- min заказ не показывается, пока /api/masters не начнёт возвращать minOrderKopecks.
- «Подписаться» отложено до появления endpoint + страницы мастера.
