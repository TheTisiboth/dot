import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { type QuestionDraft, QuestionForm } from '@/features/quiz/questionForm'
import { Page } from '@/components/ui/page'

const EMPTY: QuestionDraft = {
  difficulty: 'easy',
  modes: ['outdoor', 'indoor'],
  question: '',
  answer: '',
  wrong: [''],
  source: { title: '', url: '' },
  signal: false
}

export const Route = createFileRoute('/quiz/new')({
  component: () => <Page back={<BackLink to="/quiz" />} title="Add a question"><QuestionForm draft={EMPTY} /></Page>
})
