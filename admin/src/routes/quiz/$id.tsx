import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { submitOutcome } from '@/components/questionForm'
import { buttonVariants } from '@/components/ui/button'
import { type ErrorComponentProps, Link, createFileRoute } from '@tanstack/react-router'
import { formatDateTime } from '@/format'

export const Route = createFileRoute('/quiz/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => Promise.all([
    queryClient.ensureQueryData(orpc.quizQuestion.queryOptions({ input: { id } })),
    queryClient.ensureQueryData(orpc.quizDraft.queryOptions({ input: { id } }))
  ]),
  errorComponent: QuestionError,
  component: QuizQuestion
})

/** An unknown id stays inside the layout; any other error goes up to the root's. */
function QuestionError({ error }: ErrorComponentProps) {
  if (!(error instanceof ORPCError) || error.code !== 'NOT_FOUND') throw error
  return (
    <p className="text-sm">
      No question with this id.
      {' '}
      <Link to="/quiz" className="underline">Back to the questions</Link>
    </p>
  )
}

/** Archive, never delete: the id stays in the quiz history. Asks for confirmation first. */
function Archive({ id, version }: { id: string; version: number }) {
  const { orpc, queryClient } = Route.useRouteContext()
  const [confirming, setConfirming] = useState(false)
  const archive = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  const outcome = submitOutcome(archive.data, archive.error)
  if (outcome) return <p role={archive.error ? 'alert' : 'status'}>{outcome}</p>
  if (!confirming) return <button type="button" onClick={() => { setConfirming(true) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Archive</button>
  return (
    <span className="flex items-center gap-2">
      The quiz will never pick it again.
      <button type="button" disabled={archive.isPending} onClick={() => { archive.mutate({ kind: 'archive', id, baseVersion: version }) }} className={buttonVariants({ size: 'sm' })}>Confirm</button>
      <button type="button" onClick={() => { setConfirming(false) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Back</button>
    </span>
  )
}

function QuizQuestion() {
  const { orpc } = Route.useRouteContext()
  const { id } = Route.useParams()
  const { data: question } = useSuspenseQuery(orpc.quizQuestion.queryOptions({ input: { id } }))
  const { data: { archived, version } } = useSuspenseQuery(orpc.quizDraft.queryOptions({ input: { id } }))
  return (
    <div className="flex max-w-xl flex-col gap-4 text-sm">
      <Link to="/quiz" className="underline">Back to the questions</Link>
      <h1 className="text-base font-semibold">{archived ? `${question.id} (archived)` : question.id}</h1>
      <div className="flex gap-2">
        <Link to="/quiz/edit/$id" params={{ id }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Edit</Link>
        {!archived && <Archive id={id} version={version} />}
      </div>
      <section aria-label="Poll" className="flex flex-col gap-2 rounded-md border border-border p-4">
        {question.image && <img src={question.image} alt="Sent before the poll" className="max-w-xs" />}
        {question.intro && <p className="whitespace-pre-line">{question.intro}</p>}
        <p className="whitespace-pre-line font-medium">{question.poll}</p>
        <ol className="flex flex-col gap-1">
          {question.options.map((option, index) => (
            <li key={option} className={index === question.correctOptionId ? 'font-medium text-green-800' : undefined}>
              {index === question.correctOptionId ? `✓ ${option}` : option}
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground">The options are shuffled when the poll is posted.</p>
      </section>
      <section aria-label="Answer" className="flex flex-col gap-2 rounded-md border border-border p-4">
        {/* The bot's own reply: Telegram HTML it escaped itself, shown as the team sees it */}
        <div className="whitespace-pre-line" dangerouslySetInnerHTML={{ __html: question.answerHtml }} />
        {question.answerImage && <img src={question.answerImage} alt="Sent with the answer" className="max-w-xs" />}
      </section>
      <section aria-label="History">
        <h2 className="font-semibold">{`Asked ${question.askedAt.length} times`}</h2>
        <ul>{question.askedAt.map(at => <li key={at.getTime()}>{formatDateTime(at)}</li>)}</ul>
      </section>
    </div>
  )
}
