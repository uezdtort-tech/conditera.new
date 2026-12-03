'use client'

import { useMemo } from 'react'
import { ScrollText, ShieldCheck, FileSignature } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { useApp } from '@/lib/store'
import { legalDocuments, legalDocList, type LegalBlock, type LegalDocId } from '@/lib/legal-documents'

const DOC_META: Record<LegalDocId, { label: string; icon: typeof ScrollText }> = {
  offer: { label: 'Публичная оферта', icon: ScrollText },
  privacy: { label: 'Политика конфиденциальности', icon: ShieldCheck },
  consent: { label: 'Согласие на обработку ПДн', icon: FileSignature },
}

function Block({ block }: { block: LegalBlock }) {
  if (block.kind === 'p') {
    return <p className="text-sm leading-relaxed text-muted-foreground">{block.text}</p>
  }
  if (block.kind === 'list') {
    return (
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    )
  }
  return (
    <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm leading-relaxed text-foreground">
      {block.text}
    </p>
  )
}

function DocumentBody({ docId }: { docId: LegalDocId }) {
  const doc = legalDocuments[docId]
  return (
    <article aria-label={doc.title} className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-foreground">{doc.title}</h2>
        <span className="text-xs text-muted-foreground">Редакция от {doc.updatedAt}</span>
      </div>
      {doc.sections.map((section) => (
        <section key={section.heading} className="space-y-2.5">
          <h3 className="text-base font-semibold text-foreground">{section.heading}</h3>
          <div className="space-y-2.5">
            {section.blocks.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </div>
        </section>
      ))}
    </article>
  )
}

export function LegalView({ doc }: { doc?: LegalDocId }) {
  const { navigate } = useApp()
  const active = useMemo<LegalDocId>(() => (doc && doc in legalDocuments ? doc : 'offer'), [doc])

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <p className="text-sm text-muted-foreground">
        Юридические документы платформы «Уездный кондитер». Вопросы и запросы по правам
        субъекта данных направляйте на{' '}
        <a href="mailto:hello@conditera.ru" className="text-primary hover:underline">
          hello@conditera.ru
        </a>
        .
      </p>

      <Tabs value={active} onValueChange={(v) => navigate({ name: 'legal', doc: v as LegalDocId })} className="mt-6">
        <TabsList className="grid w-full grid-cols-1 gap-1 sm:grid-cols-3">
          {legalDocList.map((d) => {
            const meta = DOC_META[d.id]
            const Icon = meta.icon
            return (
              <TabsTrigger key={d.id} value={d.id} className="gap-2">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{meta.label}</span>
              </TabsTrigger>
            )
          })}
        </TabsList>

        {legalDocList.map((d) => (
          <TabsContent key={d.id} value={d.id}>
            <Card>
              <CardContent className="max-h-[70vh] overflow-y-auto p-6 pr-4 [scrollbar-width:thin]">
                <DocumentBody docId={d.id} />
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
