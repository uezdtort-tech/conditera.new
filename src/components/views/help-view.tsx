'use client'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Phone, Mail, MessageCircleQuestion } from 'lucide-react'
import { useApp } from '@/lib/store'
import { faqSections, supportContacts } from '@/lib/content/faq'

export function HelpView() {
  const { navigate } = useApp()

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <section aria-label="Помощь и FAQ — заголовок">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Поддержка покупателей и кондитеров</p>
        <h1 className="font-display mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Помощь и FAQ
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Ответы на частые вопросы о заказах, доставке, возвратах и работе кондитеров на платформе.
          Раздел обновляется редакцией conditera.ru.
        </p>
      </section>

      {faqSections.map((section) => (
        <section key={section.id} aria-label={section.title} className="mt-10">
          <h2 className="font-display text-2xl font-bold text-foreground">{section.title}</h2>
          <Accordion type="single" collapsible className="mt-4">
            {section.questions.map((q, i) => (
              <AccordionItem key={q.question} value={`${section.id}-${i}`}>
                <AccordionTrigger className="text-left text-base font-medium text-foreground">
                  {q.question}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {q.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      ))}

      <section aria-label="Поддержка" className="mt-12">
        <div className="rounded-xl border bg-card p-6">
          <MessageCircleQuestion className="h-8 w-8 text-primary" aria-hidden />
          <h2 className="font-display mt-3 text-xl font-bold text-foreground">Не нашли ответ?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Напишите в поддержку платформы — отвечаем {supportContacts.hours.toLowerCase()}.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <a
              href={`tel:${supportContacts.phone.replace(/[^\d+]/g, '')}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
            >
              <Phone className="h-4 w-4" aria-hidden /> {supportContacts.phone}
            </a>
            <a
              href={`mailto:${supportContacts.email}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
            >
              <Mail className="h-4 w-4" aria-hidden /> {supportContacts.email}
            </a>
          </div>
        </div>
      </section>

      <section
        aria-label="Начните с платформы"
        className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:p-8"
      >
        <div>
          <h2 className="font-display text-xl font-bold">Остались вопросы — или уже готовы заказать?</h2>
          <p className="mt-2 text-sm text-white/80">
            Выберите изделие в каталоге или опишите свою задачу — кондитеры предложат варианты.
          </p>
        </div>
        <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            size="lg"
            className="min-h-11 border border-white/30 bg-white px-6 text-primary hover:bg-white/90"
            onClick={() => navigate({ name: 'catalog' })}
          >
            Смотреть каталог
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="min-h-11 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
            onClick={() => navigate({ name: 'builder' })}
          >
            Описать свой заказ
          </Button>
        </div>
      </section>
    </div>
  )
}
