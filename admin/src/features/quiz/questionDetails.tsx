import { useMutation } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { Columns } from '@/components/ui/layout/columns'
import { Refusal } from '@/components/ui/feedback/refusal'
import { counted, formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { FLAG_REASON_LABELS } from './labels'

type Question = ApiOutputs['quizQuestion']

function RemoveMyFlag({ id }: Pick<Question, 'id'>) {
  const orpc = useOrpc()
  const remove = useMutation(orpc.removeMyQuizFlag.mutationOptions())
  return (
    <>
      <Button variant="danger" size="iconSm" aria-label="Remove your flag" disabled={remove.isPending} onClick={() => { remove.mutate({ id }) }}><ActionIcon icon={X} label="Remove" /></Button>
      <Refusal error={remove.error} className="w-full" />
    </>
  )
}

function Flags({ id, flags }: Pick<Question, 'id' | 'flags'>) {
  return (
    <Card aria-label="Flags">
      <CardTitle>{`🚩 Flagged by ${counted(flags.length, 'person', 'people')}`}</CardTitle>
      <ul>
        {flags.map(({ reason, flaggedAt, mine }) => (
          <li key={`${reason} ${flaggedAt.getTime()}`} className="flex flex-wrap items-center gap-x-2 py-1">
            {`${FLAG_REASON_LABELS[reason]}, ${formatDateTime(flaggedAt)}${mine ? ' (you)' : ''}`}
            {mine && <RemoveMyFlag id={id} />}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">Flags clear once the question is edited or archived.</p>
    </Card>
  )
}

function Poll({ image, intro, poll, options, correctOptionId }: Question) {
  return (
    <Card aria-label="Poll" className="flex flex-col gap-2">
      {image && <img src={image} alt="Sent before the poll" className="max-w-xs" />}
      {intro && <p className="whitespace-pre-line">{intro}</p>}
      <p className="whitespace-pre-line font-medium">{poll}</p>
      <ol className="flex flex-col gap-1">
        {options.map((option, index) => index === correctOptionId ? <li key={option} className="font-medium text-success">{`✓ ${option}`}</li> : <li key={option}>{option}</li>)}
      </ol>
      <p className="text-muted-foreground">The options are shuffled when the poll is posted.</p>
    </Card>
  )
}

function Answer({ answerHtml, answerImage }: Pick<Question, 'answerHtml' | 'answerImage'>) {
  return (
    <Card aria-label="Answer" className="flex flex-col gap-2">
      {/* The bot's own reply: Telegram HTML it escaped itself, shown as the team sees it */}
      <div className="whitespace-pre-line" dangerouslySetInnerHTML={{ __html: answerHtml }} />
      {answerImage && <img src={answerImage} alt="Sent with the answer" className="max-w-xs" />}
    </Card>
  )
}

function History({ askedAt }: Pick<Question, 'askedAt'>) {
  if (askedAt.length === 0) return <p className="text-muted-foreground">The quiz has not asked it yet.</p>
  return (
    <Card aria-label="History">
      <CardTitle>{askedAt.length === 1 ? 'Asked once' : `Asked ${askedAt.length} times`}</CardTitle>
      <ul>{askedAt.map(at => <li key={at.getTime()}>{formatDateTime(at)}</li>)}</ul>
    </Card>
  )
}

/** A question as the team sees it, what they flagged in it and when it was asked. */
export function QuestionDetails({ question }: { question: Question }) {
  return (
    <>
      {question.flags.length > 0 && <Flags {...question} />}
      <Columns>
        <Poll {...question} />
        <Answer {...question} />
      </Columns>
      <History askedAt={question.askedAt} />
    </>
  )
}
