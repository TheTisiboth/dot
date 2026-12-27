import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/app/backLink'
import { Page } from '@/components/ui/layout/page'
import { NEW_QUESTION } from '@/features/quiz/questionFields'
import { QuestionForm } from '@/features/quiz/questionForm'

export const Route = createFileRoute('/quiz/new')({
  component: () => <Page back={<BackLink to="/quiz" />} title="Add a question"><QuestionForm draft={NEW_QUESTION} /></Page>
})
