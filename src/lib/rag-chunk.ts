// Чистые функции RAG: чанкинг Markdown и лексический поиск (BM25-lite).
// Без зависимостей от БД и окружения — покрывается юнит-тестами.

export interface KnowledgeChunkLike {
  id?: string
  source: string
  chunkIndex: number
  title?: string | null
  text: string
}

export interface RagChunk {
  source: string
  chunkIndex: number
  title: string | null
  text: string
}

const STOP_WORDS = new Set([
  'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то', 'все', 'она', 'так',
  'его', 'но', 'да', 'ты', 'к', 'у', 'же', 'вы', 'за', 'бы', 'по', 'только', 'ее', 'мне', 'было',
  'вот', 'от', 'меня', 'еще', 'нет', 'о', 'из', 'ему', 'теперь', 'когда', 'даже', 'ну', 'ли',
  'если', 'или', 'ни', 'быть', 'был', 'него', 'до', 'вас', 'нибудь', 'уже', 'вам', 'ведь', 'там',
  'потом', 'себя', 'ничего', 'ей', 'может', 'они', 'тут', 'где', 'есть', 'надо', 'ней', 'для',
  'мы', 'тебя', 'их', 'чем', 'была', 'сам', 'чтоб', 'без', 'будто', 'чего', 'раз', 'тоже', 'себе',
  'под', 'будет', 'кто', 'этот', 'того', 'потому', 'этого', 'какой', 'совсем', 'ним', 'здесь',
  'этом', 'один', 'почти', 'мой', 'тем', 'чтобы', 'нее', 'были', 'куда', 'зачем', 'всех', 'никогда',
  'можно', 'при', 'наконец', 'два', 'об', 'другой', 'хоть', 'после', 'над', 'больше', 'тот',
  'через', 'эти', 'нас', 'про', 'всего', 'них', 'какая', 'много', 'разве', 'эту', 'моя', 'свою',
  'этой', 'перед', 'лучше', 'чуть', 'том', 'такой', 'им', 'более', 'всю', 'the', 'a', 'an', 'is',
  'are', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'it', 'this', 'that', 'be', 'as', 'at', 'by',
])

const STEM_MIN = 4

// Нормализация токена: нижний регистр, ё→е, обрезка окончаний (простой псевдостемминг)
export function tokenize(text: string): string[] {
  return (text.toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9]+/g) || [])
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
    .map((t) => (t.length > STEM_MIN + 2 ? t.slice(0, -(t.length > 7 ? 2 : 1)) : t))
}

// Чанкинг Markdown по заголовкам: фрагменты одного раздела не перелезают границу
// соседнего; длинные разделы режутся по абзацам до ~chunkSize символов.
export function chunkMarkdown(
  markdown: string,
  source: string,
  chunkSize = 900,
): RagChunk[] {
  const lines = markdown.split('\n')
  const chunks: RagChunk[] = []
  let title: string | null = null
  let buf: string[] = []
  let bufLen = 0

  const flush = () => {
    const text = buf.join('\n').trim()
    if (text.length >= 40) {
      chunks.push({ source, chunkIndex: chunks.length, title, text })
    }
    buf = []
    bufLen = 0
  }

  for (const line of lines) {
    const heading = /^(#{1,4})\s+(.+)$/.exec(line)
    if (heading) {
      flush()
      title = heading[2].trim()
      continue
    }
    buf.push(line)
    bufLen += line.length + 1
    if (bufLen >= chunkSize && !line.trim()) flush() // режем на границе абзаца
  }
  flush()
  return chunks
}

// BM25-lite: оценка релевантности запроса фрагменту
export interface ScoredChunk<T> {
  chunk: T
  score: number
}

const K1 = 1.2
const B = 0.75

export function scoreChunks<T extends KnowledgeChunkLike>(
  chunks: T[],
  query: string,
  topK = 5,
): Array<ScoredChunk<T>> {
  const qTokens = Array.from(new Set(tokenize(query)))
  if (qTokens.length === 0) return []

  const docs = chunks.map((c) => tokenize(`${c.title ?? ''} ${c.text}`))
  const avgLen = docs.reduce((s, d) => s + d.length, 0) / Math.max(docs.length, 1)

  // IDF по документам коллекции
  const df = new Map<string, number>()
  for (const q of qTokens) {
    let n = 0
    for (const d of docs) if (d.includes(q)) n++
    df.set(q, n)
  }

  const scored = chunks.map((chunk, i) => {
    const doc = docs[i]
    const len = Math.max(doc.length, 1)
    let score = 0
    for (const q of qTokens) {
      const n = df.get(q) ?? 0
      if (n === 0) continue
      const idf = Math.log(1 + (chunks.length - n + 0.5) / (n + 0.5))
      let tf = 0
      for (const t of doc) if (t === q) tf++
      score += idf * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * len) / avgLen)))
    }
    return { chunk, score }
  })

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

// Сборка контекста для ответа ИИ-помощника из найденных фрагментов
export function buildContext<T extends KnowledgeChunkLike>(scored: Array<ScoredChunk<T>>): string {
  return scored
    .map((s, i) => {
      const src = s.chunk.title ? `${s.chunk.title} (${s.chunk.source})` : s.chunk.source
      return `[${i + 1}] ${src}\n${s.chunk.text}`
    })
    .join('\n\n')
}

// Извлечь ответ без LLM: лучшие фрагменты, сжатые до разумного размера
export function composeFallbackAnswer<T extends KnowledgeChunkLike>(
  scored: Array<ScoredChunk<T>>,
  maxChars = 1200,
): string {
  if (scored.length === 0) return ''
  const parts: string[] = []
  let len = 0
  for (const s of scored) {
    const text = s.chunk.text.length > 450 ? s.chunk.text.slice(0, 447).trimEnd() + '…' : s.chunk.text
    const src = s.chunk.title ? `— ${s.chunk.title}` : ''
    const part = `${text}${src ? ` ${src}` : ''}`
    if (len + part.length > maxChars && parts.length > 0) break
    parts.push(part)
    len += part.length
  }
  return parts.join('\n\n')
}
