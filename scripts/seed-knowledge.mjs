// Сид базы знаний (RAG): чанкинг документов платформы → таблица KnowledgeChunk.
// Запуск: bun scripts/seed-knowledge.mjs  (из каталога репозитория)
import { readFileSync } from 'fs'
import path from 'path'
import { PrismaClient } from '@prisma/client'
import { chunkMarkdown } from '../src/lib/rag-chunk.ts'

const db = new PrismaClient()

const SOURCES = [
  { file: 'docs/domain/faq.md', source: 'faq.md' },
  { file: 'docs/domain/marketplace-structure.md', source: 'marketplace-structure.md' },
  { file: 'docs/domain/product-card-spec.md', source: 'product-card-spec.md' },
]

async function main() {
  let total = 0
  const perSource = []
  for (const { file, source } of SOURCES) {
    const abs = path.resolve(process.cwd(), file)
    let md
    try {
      md = readFileSync(abs, 'utf-8')
    } catch {
      console.warn(`пропущен (нет файла): ${file}`)
      continue
    }
    const chunks = chunkMarkdown(md, source)
    await db.knowledgeChunk.deleteMany({ where: { source } })
    for (const c of chunks) {
      await db.knowledgeChunk.create({
        data: { source: c.source, chunkIndex: c.chunkIndex, title: c.title, text: c.text },
      })
    }
    perSource.push(`${source}: ${chunks.length}`)
    total += chunks.length
  }
  console.log(`база знаний обновлена: всего ${total} фрагментов (${perSource.join(', ')})`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
