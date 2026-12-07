// RAG-поиск по базе знаний (таблица KnowledgeChunk) + ответ ИИ-помощника.
import { db } from './db'
import {
  buildContext,
  composeFallbackAnswer,
  scoreChunks,
  type KnowledgeChunkLike,
} from './rag-chunk'
import { askLLM } from './ai'

export interface KnowledgeHit {
  source: string
  title: string | null
  text: string
  score: number
}

export async function searchKnowledge(query: string, topK = 5): Promise<KnowledgeHit[]> {
  const chunks: KnowledgeChunkLike[] = await db.knowledgeChunk.findMany({
    orderBy: [{ source: 'asc' }, { chunkIndex: 'asc' }],
  })
  return scoreChunks(chunks, query, topK).map((s) => ({
    source: s.chunk.source,
    title: s.chunk.title ?? null,
    text: s.chunk.text,
    score: s.score,
  }))
}

// Системная роль ИИ-помощника: rbac-matrix §4.3 (AI_ASSISTANT — читает контент,
// пишет системные сообщения чата). Ответ формируется из базы знаний платформы;
// персональные данные других пользователей намеренно не выдаются.
const ASSISTANT_SYSTEM_PROMPT = `Ты — ИИ-помощник маркетплейса домашних кондитеров Conditera.
Отвечай кратко (до 150 слов), по-русски, дружелюбно и по делу, опираясь ТОЛЬКО на
приведённый контекст из базы знаний платформы. Если ответа в контексте нет — честно
скажи, что не нашёл информации, и предложи написать в поддержку. Не выдумывай правила,
сроки и цены. Покупателю и кондитеру отвечай одинаково нейтрально.`

export interface AssistantAnswer {
  answer: string
  sources: Array<{ source: string; title: string | null }>
  llmUsed: boolean
}

export async function answerQuestion(question: string): Promise<AssistantAnswer> {
  const hits = await searchKnowledge(question, 5)
  const asScored = hits.map((h) => ({
    score: h.score,
    chunk: { source: h.source, chunkIndex: 0, title: h.title, text: h.text },
  }))
  const context = buildContext(asScored)

  let answer: string | null = null
  let llmUsed = false
  if (context) {
    answer = await askLLM(
      ASSISTANT_SYSTEM_PROMPT,
      `Вопрос пользователя: ${question}\n\nКонтекст из базы знаний:\n${context}`,
    )
    llmUsed = answer !== null
  }

  if (!answer) {
    // Режим без LLM: отдаём найденные фрагменты как есть (честный извлекаемый ответ)
    const fallback = composeFallbackAnswer(asScored)
    answer = fallback
      ? fallback
      : 'Не нашёл информации по этому вопросу в базе знаний платформы. Напишите в поддержку — команда Conditera поможет.'
  }

  if (answer.length > 2900) answer = answer.slice(0, 2897).trimEnd() + '…' // лимит чата 3000

  return {
    answer,
    sources: hits.slice(0, 3).map((h) => ({ source: h.source, title: h.title })),
    llmUsed,
  }
}
