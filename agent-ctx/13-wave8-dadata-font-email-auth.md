# 13. Волна 8 — DaData-подсказки, лимиты, шрифт Brokgauz, e-mail-авторизация

Дата: 2026-12-07 · Статус: реализовано и проверено (смок 23/23, vitest 318/318, build ✓,
регресс chat-smoke 15/15). Спецификация восстановлена по уцелевшему e2e-wave8-smoke.sh.

## DaData: адрес / ИНН / банк
- src/lib/dadata.ts: единая форма ответа { suggestions: [...] }.
  - LIVE-режим при DADATA_API_KEY (suggestions.dadata.ru, address/party/bank),
    нормализация: адрес → {value, city, street, house, fias}, party →
    {inn, name, legalFormShort («ООО»/«ИП»), statusLabel («Действующая»/«Ликвидирована»)},
    банк → {bic, name, corrAccount, city}. Сбой сети/тарифа → деградация в fallback.
  - FALLBACK-режим (без ключей, dev): настоящий алгоритм контрольного числа ИНН
    (10/12 разрядов) + локальный каталог известных контрагентов/БИКов/адресов
    крупных городов. Битый ИНН → 0 подсказок; БИК всегда 9 цифр с «04».
- Роуты GET /api/dadata/{address,party,bank}: только для авторизованных (401 без
  сессии), per-user лимит 30 запросов/мин (скользящее окно в памяти; на проде —
  Redis/PG-счётчик), 429 при превышении.

## E-mail-авторизация (dev-токены вместо писем)
- Модель EmailActionToken: purpose PASSWORD_RESET | EMAIL_CONFIRM, sha256-хеш
  (сырой токен только в письме/ответе dev), TTL 30 мин, одноразовый (usedAt).
- User.emailConfirmedAt — отметка подтверждения адреса.
- POST /api/auth/email/request-reset {email}: ответ неотличим для существующего и
  несуществующего адреса (антиперечисление); в dev возвращается devToken.
- POST /api/auth/email/reset {token, password≥8}: пароль меняется атомарно с
  отметкой использования; повторный токен → 409 «Ссылка уже использована или истекла».
- POST /api/auth/email/request-confirm {email} — свой адрес (или ADMIN);
  POST /api/auth/email/confirm {token} → emailConfirmedAt.
- На проде: SMTP_HOST/… + убирается devToken (константа NODE_ENV !== 'production').

## Профиль кондитера: ИНН с отметкой проверки
- ConfectionerProfile: inn (10/12 цифр), legalForm, innVerifiedAt.
- PUT /api/confectioner/profile: innVerifiedAt ставится только при
  inn+legalForm+innVerified; ИНН без юрформы сбрасывает отметку (в ответе null).

## Шрифт Brokgauz & Efron (заголовки)
- src/fonts/BrokgauzEfron-Regular.ttf + next/font/local в layout.tsx
  (--font-display-serif). Заменяет Playfair Display: сборка больше не ходит
  в Google Fonts (исчезли шрифтовые флейки build).
- .font-display / --font-serif в globals.css используют переменную без правок.

## Проверки
- e2e-wave8-smoke.sh: 23/23 — 401 без сессии, подсказки адреса (город разобран),
  ИНН 7707083893 → ООО «Действующая», битый ИНН → 0, БИК 044525225 → найден,
  33-й запрос → 429, полный цикл сброса пароля (старый пароль отмирает, новый
  работает, повторный токен отклонён, исходный пароль восстановлен),
  подтверждение e-mail по токену, innVerifiedAt в БД (вкл/сброс).
- vitest 318/318 (+src/lib/dadata.test.ts: ИНН-чексумма, fallback-каталоги,
  лимит 30/мин, нормализация live-ответов).
- bun run build ✓ (standalone, без внешних шрифтов). Регресс: chat-smoke 15/15.

## Известные ограничения (честно)
- Реальные письма не отправляются в sandbox: SMTP не настроен, dev-токен в ответе
  API — временное решение до подключения SMTP (TODO прод: письма + rate-limit на
  request-reset по IP).
- Live-DaData в песочнице не проверялся (нет ключей); контракт нормализации
  покрыт тестами на примерах реального формата ответа.
