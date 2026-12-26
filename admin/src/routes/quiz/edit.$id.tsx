import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { QuestionForm } from '@/features/quiz/questionForm'
import { Page } from '@/components/ui/page'

export const Route = createFileRoute('/quiz/edit/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => queryClient.fetchQuery(orpc.quizDraft.queryOptions({ input: { id } })),
  component: EditQuestion
})

function EditQuestion() {
  const { id } = Route.useParams()
  // As opened, not a live query: a version read again under the form would let Save overwrite someone else's edit
  const { archived, version, ...draft } = Route.useLoaderData()
  return (
    <Page back={<BackLink to="/quiz" />} title="Edit the question">
      {archived && <p className="text-muted-foreground">Archived: the quiz no longer picks it.</p>}
      <QuestionForm draft={draft} stored={{ id, version }} />
    </Page>
  )
}
