import { ORPCError } from '@orpc/client'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Pencil } from 'lucide-react'
import { useState } from 'react'
import { NotFound } from '@/app/notFound'
import { BackLink } from '@/components/ui/backLink'
import { ArchiveQuestion } from '@/features/quiz/archiveQuestion'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Page } from '@/components/ui/page'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { FLAG_REASON_LABELS } from '@/features/quiz/labels'
import { formatDateTime } from '@/lib/format'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/quiz/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => Promise.all([
    queryClient.ensureQueryData(orpc.quizQuestion.queryOptions({ input: { id } })),
    queryClient.ensureQueryData(orpc.quizDraft.queryOptions({ input: { id } }))
  ]).catch((error: unknown) => {
    throw error instanceof ORPCError && error.code === 'NOT_FOUND' ? notFound() : error
  }),
  notFoundComponent: () => <NotFound to="/quiz" />,
  component: QuizQuestion
})

function QuizQuestion() {
  const orpc = useOrpc()
  const { id } = Route.useParams()
  const { data: question } = useSuspenseQuery(orpc.quizQuestion.queryOptions({ input: { id } }))
  const { data: { archived, version } } = useSuspenseQuery(orpc.quizDraft.queryOptions({ input: { id } }))
  const [archiving, setArchiving] = useState(false)
  const ArchiveIcon = archived ? ArchiveRestore : Archive
  return (
    <Page
      back={<BackLink to="/quiz" />}
      title={archived ? 'Question (archived)' : 'Question'}
      // The id /quiz_preview takes
      beside={<code className="text-xs text-muted-foreground">{question.id}</code>}
      actions={(
        <>
          <Link to="/quiz/edit/$id" params={{ id }} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Pencil aria-hidden className="size-4" />
            Edit
          </Link>
          <Button variant="outline" size="sm" aria-expanded={archiving} onClick={() => { setArchiving(!archiving) }}>
            <ArchiveIcon aria-hidden className="size-4" />
            {archived ? 'Unarchive' : 'Archive'}
          </Button>
        </>
      )}
    >
      {archiving && <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(false) }} />}
      {question.flags.length > 0 && (
        <Card aria-label="Flags">
          <CardTitle>{question.flags.length === 1 ? '🚩 Flagged by 1 person' : `🚩 Flagged by ${question.flags.length} people`}</CardTitle>
          <ul>{question.flags.map(({ reason, flaggedAt }) => <li key={`${reason} ${flaggedAt.getTime()}`}>{`${FLAG_REASON_LABELS[reason]}, ${formatDateTime(flaggedAt)}`}</li>)}</ul>
          <p className="text-muted-foreground">Flags clear once the question is edited or archived.</p>
        </Card>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card aria-label="Poll" className="flex flex-col gap-2">
          {question.image && <img src={question.image} alt="Sent before the poll" className="max-w-xs" />}
          {question.intro && <p className="whitespace-pre-line">{question.intro}</p>}
          <p className="whitespace-pre-line font-medium">{question.poll}</p>
          <ol className="flex flex-col gap-1">
            {question.options.map((option, index) => (
              <li key={option} className={index === question.correctOptionId ? 'font-medium text-success' : undefined}>
                {index === question.correctOptionId ? `✓ ${option}` : option}
              </li>
            ))}
          </ol>
          <p className="text-muted-foreground">The options are shuffled when the poll is posted.</p>
        </Card>
        <Card aria-label="Answer" className="flex flex-col gap-2">
          {/* The bot's own reply: Telegram HTML it escaped itself, shown as the team sees it */}
          <div className="whitespace-pre-line" dangerouslySetInnerHTML={{ __html: question.answerHtml }} />
          {question.answerImage && <img src={question.answerImage} alt="Sent with the answer" className="max-w-xs" />}
        </Card>
      </div>
      {question.askedAt.length === 0
        ? <p className="text-muted-foreground">The quiz has not asked it yet.</p>
        : (
            <Card aria-label="History">
              <CardTitle>{question.askedAt.length === 1 ? 'Asked once' : `Asked ${question.askedAt.length} times`}</CardTitle>
              <ul>{question.askedAt.map(at => <li key={at.getTime()}>{formatDateTime(at)}</li>)}</ul>
            </Card>
          )}
    </Page>
  )
}
