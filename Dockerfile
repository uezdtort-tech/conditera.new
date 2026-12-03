# ---------- Stage 1: зависимости и сборка ----------
FROM node:20-alpine AS builder

WORKDIR /app

# Сначала только манифесты — слой кэшируется, пока package.json не менялся
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .

# Клиент генерируется из PostgreSQL-схемы (боевая БД — postgres)
RUN npx prisma generate --schema prisma/schema.postgresql.prisma

# output: "standalone" в next.config.ts — build кладёт самодостаточный сервер
# в .next/standalone; скрипт build дополнительно копирует static и public
RUN npm run build

# ---------- Stage 2: runtime ----------
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Некорневой пользователь
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# В standalone-сборку уже скопированы .next/static и public (см. скрипт build)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
