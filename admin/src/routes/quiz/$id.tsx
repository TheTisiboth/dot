import { ORPCError } from '@orpc/client'
import { useSuspenseQuery } from '@tanstack/react-query'
import { type ErrorComponentProps, Link, createFileRoute } from '@tanstack/react-router'
import { formatDateTime } from '@/format'

export const Route = createFileRoute('/quiz/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => queryClient.ensureQueryData(orpc.quizQuestion.queryOptions({ input: { id } })),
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

function QuizQuestion() {
  const { orpc } = Route.useRouteContext()
  const { id } = Route.useParams()
  const { data: question } = useSuspenseQuery(orpc.quizQuestion.queryOptions({ input: { id } }))
  return (
    <div className="flex max-w-xl flex-col gap-4 text-sm">
      <Link to="/quiz" className="underline">Back to the questions</Link>
      <h1 className="text-base font-semibold">{question.id}</h1>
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
