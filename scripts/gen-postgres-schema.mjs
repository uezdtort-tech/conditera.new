#!/usr/bin/env bun
/**
 * Генерация prisma/schema.postgresql.prisma из основного schema.prisma:
 *  - provider: sqlite → postgresql
 *  - url: file:../db/custom.db → env("DATABASE_URL")
 *
 * Запуск: bun scripts/gen-postgres-schema.mjs
 * Прод-миграция: DATABASE_URL=postgres://… bunx prisma db push --schema prisma/schema.postgresql.prisma
 */

import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync('prisma/schema.prisma', 'utf8')

const pg = src.replace(
  /datasource db \{[\s\S]*?\n\}/,
  `datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}`,
)

if (pg === src) {
  console.error('Не удалось заменить datasource db { … } — проверьте schema.prisma')
  process.exit(1)
}

writeFileSync('prisma/schema.postgresql.prisma', pg)
console.log('OK: prisma/schema.postgresql.prisma сгенерирована (provider=postgresql, url=env("DATABASE_URL"))')
