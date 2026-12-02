import { PrismaClient } from '@prisma/client'
const db = new PrismaClient()
async function main() {
  const txs = await db.financialTransaction.findMany({ include: { entries: true }, orderBy: { createdAt: 'desc' }, take: 3 })
  for (const t of txs) {
    const deb = t.entries.filter(e => e.direction === 'debit').reduce((s, e) => s + e.amountKopecks, 0)
    const cred = t.entries.filter(e => e.direction === 'credit').reduce((s, e) => s + e.amountKopecks, 0)
    console.log(`${t.businessType} ${t.idempotencyKey}: debit=${deb} credit=${cred} ${deb === cred ? 'BALANCED' : '*** IMBALANCED ***'}`)
    for (const e of t.entries) console.log(`   ${e.direction.padEnd(6)} ${e.accountCode.padEnd(20)} ${e.amountKopecks}`)
  }
}
main().finally(() => db.$disconnect())
