import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { QuestionForm } from '@/components/questionForm'

export const Route = createFileRoute('/quiz/edit/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => queryClient.ensureQueryData(orpc.quizDraft.queryOptions({ input: { id } })),
  component: EditQuestion
})

function EditQuestion() {
  const { orpc } = Route.useRouteContext()
  const { id } = Route.useParams()
  const { data: { archived, version, ...draft } } = useSuspenseQuery(orpc.quizDraft.queryOptions({ input: { id } }))
  return (
    <div className="flex flex-col gap-3">
      {archived && <p className="text-sm text-muted-foreground">Archived: the quiz no longer picks it.</p>}
      <QuestionForm draft={draft} stored={{ id, version }} />
    </div>
  )
}
