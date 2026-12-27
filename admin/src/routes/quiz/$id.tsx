import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { Archive, ArchiveRestore, Pencil } from 'lucide-react'
import { useState } from 'react'
import { NotFound } from '@/app/notFound'
import { BackLink } from '@/app/backLink'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { Page } from '@/components/ui/layout/page'
import { ArchiveQuestion } from '@/features/quiz/archiveQuestion'
import { QuestionDetails } from '@/features/quiz/questionDetails'
import { isRefusedWith } from '@/lib/errors'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/quiz/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => Promise.all([
    queryClient.ensureQueryData(orpc.quizQuestion.queryOptions({ input: { id } })),
    queryClient.ensureQueryData(orpc.quizDraft.queryOptions({ input: { id } }))
  ]).catch((error: unknown) => { throw isRefusedWith(error, 'NOT_FOUND') ? notFound() : error }),
  notFoundComponent: () => <NotFound to="/quiz" />,
  component: QuizQuestion
})

function QuizQuestion() {
  const orpc = useOrpc()
  const { id } = Route.useParams()
  const { data: question } = useSuspenseQuery(orpc.quizQuestion.queryOptions({ input: { id } }))
  const { data: { archived, version } } = useSuspenseQuery(orpc.quizDraft.queryOptions({ input: { id } }))
  const [archiving, setArchiving] = useState(false)
  return (
    <Page
      back={<BackLink to="/quiz" />}
      title={archived ? 'Question (archived)' : 'Question'}
      // The id /quiz_preview takes
      beside={<code className="text-xs text-muted-foreground">{question.id}</code>}
      actions={(
        <>
          <ButtonLink to="/quiz/edit/$id" params={{ id }} variant="outline" size="sm" icon={Pencil}>Edit</ButtonLink>
          <ExpandButton variant="outline" icon={archived ? ArchiveRestore : Archive} open={archiving} setOpen={setArchiving}>{archived ? 'Unarchive' : 'Archive'}</ExpandButton>
        </>
      )}
    >
      {archiving && <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(false) }} />}
      <QuestionDetails question={question} />
    </Page>
  )
}
