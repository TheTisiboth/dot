import { createFileRoute } from '@tanstack/react-router'
import { type QuestionDraft, QuestionForm } from '@/components/questionForm'

const EMPTY: QuestionDraft = {
  id: '',
  difficulty: 'easy',
  modes: ['outdoor', 'indoor'],
  question: '',
  answer: '',
  wrong: [''],
  source: { title: '', url: '' },
  signal: false
}

export const Route = createFileRoute('/quiz/new')({
  component: () => <QuestionForm draft={EMPTY} />
})
