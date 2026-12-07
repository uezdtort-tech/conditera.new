# 10. Волна 9 — ИИ-помощник + RAG, Telegram-бот, публикации в соцсети, cron, дожим чата

Дата: 2026-12-07 · Статус: реализовано и проверено (смок 32/32, юнит 93/93, build ✓)
Примечание: волна реализована повторно после перезапуска песочницы (код восстановлен
из контекста работ поверх клона GitHub main; база волны 5 сохранена в репозитории).

## Ф1. Чат-дожим
- POST /api/messages: mediaUrl (вложение-изображение), notify() адресатам
  («Новое сообщение в чате» + ссылка на чат).
- PATCH /api/messages: readAt по контексту (чужие сообщения); UI: ✓/✓✓ в ChatPanel,
  mark-read при открытии чата (ChatPanel + MiniChat в cabinet).
- Модель Message: senderId nullable (системные сообщения без сессии), readAt, mediaUrl.

## Ф2. RAG + ИИ-помощник (роль AI_ASSISTANT, rbac-matrix §4.3)
- src/lib/rag-chunk.ts: чанкинг Markdown по заголовкам (~900 симв.), псевдостемминг,
  BM25-lite поиск; юнит-тесты.
- src/lib/rag.ts: searchKnowledge по KnowledgeChunk + answerQuestion().
- src/lib/ai.ts: обёртка z-ai-web-dev-sdk (chat.completions, thinking disabled,
  timeout 30с, отключение при сбое). LLM реально отвечает (llmUsed=true в смоке).
- POST /api/assistant/ask {question, requestId?}: RAG-контекст top-5 → LLM → ответ;
  при requestId — системное сообщение (isSystem=true, senderId=null) в чате заявки.
- UI: кнопка «🤖 Спросить помощника» в ChatPanel (order/request-view) и MiniChat (cabinet).
- scripts/seed-knowledge.mjs: сид 89 фрагментов (faq.md 30, marketplace-structure 23,
  product-card-spec 36).

## Ф3. Telegram-бот
- src/lib/telegram.ts: Bot API (no-op без TELEGRAM_BOT_TOKEN), parseUpdate (pure),
  formatNotify/escapeHtml, checkWebhookSecret — юнит-тесты.
- POST /api/telegram/link: одноразовый 6-симв. код (15 мин); GET — статус привязки.
- POST /api/telegram/webhook (секрет X-Telegram-Bot-Api-Secret-Token):
  /start <код> → привязка User.telegramChatId; /status — последние заказы;
  /faq <вопрос> и просто текст → RAG-ответ; /unlink.
- notify() двухканальный: приложение + Telegram (если привязан и токен задан).
- User.telegramChatId — @unique (один Telegram-чат ↔ один аккаунт).

## Ф4. Публикации в соцсети (требование владельца: карточка → согласование админа → публикация)
- Модель SocialPost: author, targetType PRODUCT|NEWS|CUSTOM, caption, mediaUrl,
  channels JSON, статус-машина DRAFT→ON_REVIEW→APPROVED/REJECTED→SCHEDULED→PUBLISHED
  (+APPROVED→ON_REVIEW возврат), reviewer, scheduledAt, externalUrls.
- src/lib/social.ts: canTransition (pure), адаптеры VK wall.post и Telegram
  sendPhoto/sendMessage; без токенов — честный skipped с причиной.
- API: GET/POST /api/social-posts (автор: свои; админ: ?scope=all),
  POST /[id]/review (approve/reject/schedule — ADMIN), POST /[id]/publish
  (ADMIN или cron-секрет; PUBLISHED только если хотя бы один канал подтвердил).
- UI: вкладка «Публикации» в кабинете (форма карточки + список + Telegram-привязка,
  src/components/social-posts-panel.tsx), вкладка «Публикации» в admin-dashboard
  (очередь ON_REVIEW: согласовать/отклонить/запланировать/согласовать-и-опубликовать + история).

## Ф5. Cron-автоматизации (ТЗ §7.11)
- src/lib/scheduler.ts: abandoned-cart (напоминание раз в 24ч), digest (9:00),
  bonus-burn (промокоды isActive=false, сертификаты → баланс 0 + уведомление),
  backup (копия SQLite в db/backups/), scheduled-posts (отложенная публикация).
- POST /api/cron/[job] (x-cron-secret; без CRON_SECRET закрыт), GET — расписание.
- scripts/cron-runner.sh — внешний раннер до миграции на pg_cron.

## Схема/инфра
- Новые модели: TelegramLinkCode, SocialPost, KnowledgeChunk; User.telegramChatId @unique.
- .env.example дополнен секциями Telegram/VK/cron; scripts/cron-runner.sh.

## Проверки
- vitest: 93/93 (finance 63 + rag-chunk 8 + social 11 + telegram 8 + …).
- e2e-wave9-smoke.sh (scripts/ песочницы): 32/32 — notify чата, readAt,
  assistant(llm=true)+isSystem, привязка TG (уникальный chatId), 403 без секрета,
  FAQ-вебхук, /status, конвейер публикации (ON_REVIEW→409→APPROVED→skipped без
  токенов→SCHEDULED), cron×5 + backup-файл + 403 без секрета.
- bun run build: ✓, TypeScript без ошибок.

## Известные ограничения (честно)
- PUBLISHED не достижим в песочнице: нет реальных токенов VK/Telegram-канала —
  документированная деградация; путь проверен юнит-тестами машины статусов.
- Реальная доставка в Telegram требует TELEGRAM_BOT_TOKEN + setWebhook.
