import { describe, it, expect } from 'vitest'
import { chunkMarkdown, tokenize, scoreChunks, composeFallbackAnswer } from './rag-chunk'

describe('chunkMarkdown', () => {
  const md = `# Первый раздел

Абзац с важной информацией про оплату заказа на платформе. Достаточно длинный
абзац, чтобы пройти порог в 40 символов и попасть в базу знаний.

## Вложенный подраздел

Короткая строка.

Ещё один содержательный абзац про сроки и выплаты кондитерам.

# Второй раздел

Финальный текст про поддержку и уведомления пользователей системы.`

  it('режет документ по заголовкам, не смешивая разделы', () => {
    const chunks = chunkMarkdown(md, 'test.md')
    expect(chunks.length).toBeGreaterThanOrEqual(3)
    expect(chunks.every((c) => c.source === 'test.md')).toBe(true)
    // индексы непрерывные с нуля
    expect(chunks.map((c) => c.chunkIndex)).toEqual(chunks.map((_, i) => i))
  })

  it('переносит заголовок раздела в title фрагментов', () => {
    const chunks = chunkMarkdown(md, 'test.md')
    expect(chunks[0].title).toBe('Первый раздел')
    expect(chunks.some((c) => c.title === 'Вложенный подраздел')).toBe(true)
    expect(chunks.at(-1)?.title).toBe('Второй раздел')
  })

  it('отбрасывает мелкие огрызки (<40 символов)', () => {
    const tiny = '# Заголовок\n\nКоротко.\n\n# Другой\n\nЗдесь достаточно длинный содержательный текст, который точно пройдёт порог.'
    const chunks = chunkMarkdown(tiny, 'x.md')
    expect(chunks.every((c) => c.text.length >= 40)).toBe(true)
  })
})

describe('tokenize', () => {
  it('нормализует регистр и ё', () => {
    expect(tokenize('Ёлки И Палки')).toEqual(expect.arrayContaining(['елки', 'палки']))
  })
  it('отбрасывает стоп-слова и короткие токены', () => {
    expect(tokenize('и в не a b он')).toEqual([])
  })
})

describe('scoreChunks (BM25-lite)', () => {
  const chunks = [
    { source: 'a.md', chunkIndex: 0, title: 'Оплата', text: 'Оплата заказа проходит через эскроу: деньги хранятся на счете до завершения.' },
    { source: 'b.md', chunkIndex: 0, title: 'Выплаты', text: 'Выплаты кондитерам происходят дважды в неделю после холда 24 часа.' },
    { source: 'c.md', chunkIndex: 0, title: 'Прочее', text: 'Каталог содержит торты и капкейки разных категорий.' },
  ]

  it('ставит релевантный фрагмент на первое место', () => {
    const scored = scoreChunks(chunks, 'как происходит оплата заказа?', 3)
    expect(scored[0].chunk.source).toBe('a.md')
    expect(scored[0].score).toBeGreaterThan(0)
  })

  it('находит фрагмент по слову из заголовка', () => {
    const scored = scoreChunks(chunks, 'выплаты кондитерам', 3)
    expect(scored[0].chunk.source).toBe('b.md')
  })

  it('возвращает пустой список при нулевой релевантности', () => {
    expect(scoreChunks(chunks, 'космонавт Марс ракета', 3)).toEqual([])
  })
})

describe('composeFallbackAnswer', () => {
  it('собирает ответ из фрагментов и уважает лимит', () => {
    const scored = [
      { score: 5, chunk: { source: 'a.md', chunkIndex: 0, title: 'Оплата', text: 'Оплата через эскроу.'.padEnd(100, 'текст') } },
      { score: 3, chunk: { source: 'b.md', chunkIndex: 1, title: null, text: 'Выплаты дважды в неделю.' } },
    ]
    const answer = composeFallbackAnswer(scored, 150)
    expect(answer).toContain('эскроу')
    expect(answer.length).toBeLessThanOrEqual(210)
  })
  it('пустой результат — пустая строка', () => {
    expect(composeFallbackAnswer([])).toBe('')
  })
})
