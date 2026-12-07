// Реестр фактических обращений к БД: маршрут → модели → операции CRUD.
// Ревизия домена: не «ER по названиям таблиц», а трассировка реального кода.
// Запуск: node scripts/gen-access-registry.mjs  (репозиторий conditera.new)
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const API_DIR = join(ROOT, 'src', 'app', 'api')
const OUT = join(ROOT, 'docs', 'domain', 'access-registry.md')

const OP_CLASS = {
  findUnique: 'R', findFirst: 'R', findMany: 'R', aggregate: 'R', count: 'R', groupBy: 'R',
  create: 'C', createMany: 'C',
  update: 'U', updateMany: 'U',
  upsert: 'C/U',
  delete: 'D', deleteMany: 'D',
}

function walkRoutes(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walkRoutes(p))
    else if (name === 'route.ts') out.push(p)
  }
  return out
}

function extractOps(src) {
  // обращения вида db.<model>.<op> и tx.<model>.<op>, включая tx из $transaction
  const re = /\b(?:db|tx)\.([a-zA-Z][a-zA-Z0-9]*)\.(findUnique|findFirst|findMany|aggregate|count|groupBy|create|createMany|update|updateMany|upsert|delete|deleteMany)\b/g
  const map = new Map() // model -> Set(op)
  let m
  while ((m = re.exec(src))) {
    const [, model, op] = m
    if (!map.has(model)) map.set(model, new Set())
    map.get(model).add(op)
  }
  return map
}

const routes = walkRoutes(API_DIR)
const rows = []
for (const path of routes) {
  const src = readFileSync(path, 'utf8')
  const rel = relative(join(ROOT, 'src', 'app'), path).replace(/\\/g, '/')
  const map = extractOps(src)
  const txCount = (src.match(/\$transaction/g) || []).length
  const handlers = (src.match(/export async function (GET|POST|PATCH|PUT|DELETE)/g) || []).map((s) => s.split(' ')[3]).join(',')
  const models = [...map.entries()]
    .map(([model, ops]) => `${model}:${[...ops].map((o) => OP_CLASS[o] ?? o).join('/')}`)
    .sort()
    .join(', ')
  rows.push({ route: '/' + rel.replace('/route.ts', ''), handlers, models, tx: txCount })
}

// группировка по доменам (первый сегмент маршрута)
const byDomain = new Map()
for (const r of rows) {
  const seg = r.route.split('/')[2] || r.route.split('/')[1] || '(root)'
  if (!byDomain.has(seg)) byDomain.set(seg, [])
  byDomain.get(seg).push(r)
}

let md = `# Реестр фактических обращений к БД (трассировка кода)

Сгенерирован scripts/gen-access-registry.mjs по src/app/api/**/route.ts.
Операции: R=чтение, C=создание, U=изменение, D=удаление; «tx:N» — число \$transaction.
Реестр показывает, кто РЕАЛЬНО читает и пишет каждую модель, а не названия таблиц.

Всего маршрутов: ${rows.length}. Модели, не встречающиеся ни в одном маршруте, обслуживаются
только через lib-модули (например FinancialLedgerEntry — через lib/finance) или сидом.

`
for (const [domain, list] of [...byDomain.entries()].sort()) {
  md += `## /${domain} (${list.length} маршрутов)\n\n| Маршрут | Handlers | Модели:операции | tx |\n| --- | --- | --- | --- |\n`
  for (const r of list.sort((a, b) => a.route.localeCompare(b.route))) {
    md += `| ${r.route} | ${r.handlers || '-'} | ${r.models || '—'} | ${r.tx || ''} |\n`
  }
  md += '\n'
}
mkdirSync(join(ROOT, 'docs', 'domain'), { recursive: true })
writeFileSync(OUT, md)
console.log(`OK: ${rows.length} маршрутов → ${OUT}`)
