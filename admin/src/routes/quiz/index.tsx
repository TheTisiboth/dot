import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { NoMatch } from '@/components/ui/feedback/noMatch'
import { Page } from '@/components/ui/layout/page'
import { tableSearchSchema } from '@/components/ui/display/table/tableSearch'
import { QuestionsTable } from '@/features/quiz/questionsTable'
import { QuizFilters, matchesFilters, quizFiltersSchema } from '@/features/quiz/quizFilters'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/quiz/')({
  validateSearch: tableSearchSchema.extend(quizFiltersSchema.shape),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
  component: Quiz
})

function Quiz() {
  const orpc = useOrpc()
  const filters = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: { questions } } = useSuspenseQuery(orpc.quizQuestions.queryOptions())
  const shown = questions.filter(matchesFilters(filters))
  const noMatch = shown.length === 0 && questions.length > 0
  return (
    <Page title="Quiz" actions={<ButtonLink to="/quiz/new" size="sm" icon={Plus}>Add a question</ButtonLink>}>
      <QuizFilters filters={filters} onChange={change => { void navigate({ search: previous => ({ ...previous, ...change, page: undefined }), replace: true }) }} />
      {noMatch
        ? <NoMatch noun="question" showAll={<Link from={Route.fullPath} search={{}} className="self-start link">Show all</Link>} />
        : <QuestionsTable questions={shown} />}
    </Page>
  )
}
