import { ORPCError } from '@orpc/client'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useCan } from '@/auth'
import { ArchiveQuestion } from '@/components/archiveQuestion'
import { Button, buttonVariants } from '@/components/ui/button'
import { type ErrorComponentProps, Link, createFileRoute } from '@tanstack/react-router'
import { FLAG_REASON_LABELS, formatDateTime } from '@/format'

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

const timesAsked = (times: number): string => {
  if (times === 0) return 'Never asked'
  return times === 1 ? 'Asked once' : `Asked ${times} times`
}

function QuizQuestion() {
  const { orpc } = Route.useRouteContext()
  const { id } = Route.useParams()
  const { data: question } = useSuspenseQuery(orpc.quizQuestion.queryOptions({ input: { id } }))
  const { data: { archived, version } } = useSuspenseQuery(orpc.quizDraft.queryOptions({ input: { id } }))
  const [archiving, setArchiving] = useState(false)
  const can = useCan()
  return (
    <div className="flex max-w-xl flex-col gap-4 text-sm">
      <Link to="/quiz" className="underline">Back to the questions</Link>
      <h1 className="text-base font-semibold">
        {archived ? 'Question (archived)' : 'Question'}
        {/* The id /quiz_preview takes */}
        <code className="ml-2 text-xs font-normal text-muted-foreground">{question.id}</code>
      </h1>
      <div className="flex gap-2">
        <Link to="/quiz/edit/$id" params={{ id }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Edit</Link>
        {archiving
          ? <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(false) }} />
          : can('suggestQuizChanges') && <Button variant="ghost" size="sm" onClick={() => { setArchiving(true) }}>{archived ? 'Unarchive' : 'Archive'}</Button>}
      </div>
      {question.flags.length > 0 && (
        <section aria-label="Flags" className="rounded-md border border-border bg-card p-4">
          <h2 className="font-semibold">{question.flags.length === 1 ? '🚩 Flagged by 1 person' : `🚩 Flagged by ${question.flags.length} people`}</h2>
          <ul>{question.flags.map(({ reason, flaggedAt }) => <li key={`${reason} ${flaggedAt.getTime()}`}>{`${FLAG_REASON_LABELS[reason]}, ${formatDateTime(flaggedAt)}`}</li>)}</ul>
          <p className="text-muted-foreground">Flags clear once the question is edited or archived.</p>
        </section>
      )}
      <section aria-label="Poll" className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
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
      <section aria-label="Answer" className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
        {/* The bot's own reply: Telegram HTML it escaped itself, shown as the team sees it */}
        <div className="whitespace-pre-line" dangerouslySetInnerHTML={{ __html: question.answerHtml }} />
        {question.answerImage && <img src={question.answerImage} alt="Sent with the answer" className="max-w-xs" />}
      </section>
      <section aria-label="History">
        <h2 className="font-semibold">{timesAsked(question.askedAt.length)}</h2>
        <ul>{question.askedAt.map(at => <li key={at.getTime()}>{formatDateTime(at)}</li>)}</ul>
      </section>
    </div>
  )
}
