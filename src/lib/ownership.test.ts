import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'

// ============================================================================
// Инвариант владения фактами (архитектурная ревизия БД, docs/domain/db-canonical-model.md).
// У статусных/финансовых столбцов есть модуль-владелец: менять факт может ТОЛЬКО он.
// Тест сканирует исходники и падает, если запретный столбец пишется вне файла-владельца.
// Новое легитимное место записи = осознанное изменение этого allow-list'а в ревизии.
// ============================================================================

const SRC = join(__dirname, '..', '..', 'src')

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) out.push(...walk(p))
    else if (p.endsWith('.ts') || p.endsWith('.tsx')) out.push(p)
  }
  return out
}

interface OwnershipRule {
  /** столбец/факт, который нельзя писать извне владельца */
  pattern: RegExp
  /** файлы-владельцы (относительно src/), где запись легитимна */
  owners: string[]
  title: string
}

const RULES: OwnershipRule[] = [
  {
    // переход платёжного статуса заказа (создание с UNPAID и подтверждение прямого платежа
    // пока в роутах — конфликт К3/К4, перенос в lib/payments/settle.ts запланирован фазой 1)
    pattern: /paymentStatus:\s*['"][A-Z_]+['"]/,
    owners: ['lib/payments/server.ts', 'lib/payments/order-payment.ts', 'app/api/orders/route.ts', 'app/api/orders/[id]/route.ts'],
    title: 'Order.paymentStatus — владелец lib/payments (платёжный контур)',
  },
  {
    // проводки движения денег — только ledger-контур
    pattern: /recordLedger\(/,
    owners: ['lib/payments/server.ts', 'app/api/payments/[id]/refund/route.ts', 'app/api/payouts/route.ts', 'app/api/orders/[id]/dispute/route.ts', 'app/api/orders/[id]/route.ts', 'lib/finance/escrow.ts', 'lib/ledger.ts'],
    title: 'FinancialTransaction (двойная запись) — владелец платёжно-финансового контура',
  },
  {
    // баланс эскроу — проекция проводок; менять только в транзакции с проводкой (конфликт К2)
    pattern: /escrowKopecks:\s*\{/,
    owners: ['lib/payments/server.ts', 'app/api/payouts/route.ts', 'app/api/orders/[id]/dispute/route.ts', 'app/api/orders/[id]/route.ts'],
    title: 'escrowKopecks — проекция ledger-контура (К2: фаза 2 выделит AccountBalance)',
  },
  {
    // агрегат исполнения — домен lib/execution
    pattern: /executionState:\s*['"][A-Z_]+['"]/,
    owners: ['lib/execution.ts', 'app/api/orders/[id]/executors/route.ts', 'app/api/orders/[id]/executors/[eid]/route.ts'],
    title: 'Order.executionState — владелец lib/execution',
  },
  {
    // события праздника пишутся ТОЛЬКО через writeMomentEvent (дедуп по операции провайдера)
    pattern: /personalMomentEvent\.create/,
    owners: ['lib/pm/moment-events.ts'],
    title: 'PersonalMomentEvent — журнал пишется только через writeMomentEvent (дедуп)',
  },
  {
    // факт возврата: claim по providerRefundId — только в lib/pm
    pattern: /paymentRefund\.create/,
    owners: ['lib/pm/moment-events.ts'],
    title: 'PaymentRefund — claim факта возврата только через claimProviderRefund',
  },
  {
    // производный счётчик каталога (ревизия §10.6): единственный писатель — чекаут
    pattern: /ordersCount:\s*\{/,
    owners: ['app/api/orders/route.ts'],
    title: 'Product.ordersCount — производное, писатель только чекаут',
  },
  {
    // галерея товара — один контур записи (находка 1 ревизии): конструктор товаров
    pattern: /imagesJson:\s*JSON/,
    owners: ['app/api/confectioner/products/route.ts', 'scripts/seed.ts'],
    title: 'Product.imagesJson — один контур записи (конструктор товаров)',
  },
  {
    // рейтинг — производное (находка 3 ревизии): пересчёт только в транзакции отзыва
    pattern: /ratingAvg:\s*Number/,
    owners: ['app/api/orders/[id]/review/route.ts'],
    title: 'ratingAvg/ratingCount — производное, пересчёт только в роуте отзыва',
  },
]

const relFiles = walk(SRC).map((p) => relative(join(SRC), p).replace(/\\/g, '/'))

function violations(rule: OwnershipRule): string[] {
  const bad: string[] = []
  for (const rel of relFiles) {
    if (rel.endsWith('.test.ts')) continue // тесты легитимно упражняют владельцев
    if (rule.owners.includes(rel)) continue
    const content = readFileSync(join(SRC, rel), 'utf-8')
    if (rule.pattern.test(content)) bad.push(rel)
  }
  return bad
}

describe('инвариант владения бизнес-фактами', () => {
  for (const rule of RULES) {
    it(rule.title, () => {
      const bad = violations(rule)
      expect(
        bad,
        `Столбец/факт записывается вне модуля-владельца: ${bad.join(', ')}. ` +
          `Перенесите запись в ${rule.owners.join(', ')} или осознанно обновите allow-list ревизии.`
      ).toEqual([])
    })
  }
})
