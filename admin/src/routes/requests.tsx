import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useCan } from '@/lib/auth'
import { DataTable } from '@/components/ui/dataTable'
import { columnsOf } from '@/components/ui/table/tableFeatures'
import { tableSearchSchema } from '@/components/ui/table/tableSearch'
import { useAppForm } from '@/components/ui/form'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Refusal } from '@/components/ui/refusal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Page } from '@/components/ui/page'
import { Pill } from '@/components/ui/pill'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/requests')({
  validateSearch: tableSearchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
  component: Requests
})

type Request = ApiOutputs['quizRequests'][number]

const KIND_LABELS = { create: 'New', update: 'Edit', archive: 'Archive', unarchive: 'Unarchive' }
const STATUS_LABELS = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected' }
const STATUS_TONES = { pending: 'warning', approved: 'success', rejected: 'danger' } as const

/** A reviewer's Approve, unless it could only fail, and Reject with the reason the requester will read. */
function Review({ id, stale }: { id: number; stale: boolean }) {
  const orpc = useOrpc()
  const review = useMutation(orpc.reviewQuizRequest.mutationOptions())
  const form = useAppForm({ defaultValues: { reason: '' }, onSubmit: async ({ value: { reason } }) => { await review.mutateAsync({ id, decision: 'reject', reason }) } })
  return (
    <form.AppForm>
      <form.Form className="flex flex-wrap items-center gap-2">
        {!stale && <Button size="icon" disabled={review.isPending} onClick={() => { review.mutate({ id, decision: 'approve' }) }}><ActionIcon action="approve" /></Button>}
        <div className="flex min-w-0 flex-1 gap-2">
          <form.Field name="reason">
            {field => <Input name={field.name} value={field.state.value} onChange={event => { field.handleChange(event.target.value) }} onBlur={field.handleBlur} aria-label="Why you reject it" placeholder="Why you reject it" className="min-w-0 flex-1" />}
          </form.Field>
          <Button type="submit" variant="outline" size="icon" disabled={review.isPending}><ActionIcon action="reject" /></Button>
        </div>
        <Refusal error={review.error} className="w-full" />
      </form.Form>
    </form.AppForm>
  )
}

const statusText = ({ status, reason }: Request): string => reason ? `${STATUS_LABELS[status]}: ${reason}` : STATUS_LABELS[status]

function Status({ status, reason }: Request) {
  return (
    <div className="inline-flex flex-col items-start gap-1 align-top">
      <Pill tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Pill>
      {reason && <span className="max-w-xs text-muted-foreground">{reason}</span>}
    </div>
  )
}

function WaitingReview({ id, status, effect }: Request) {
  const can = useCan()
  return status === 'pending' && can('reviewQuizChanges') && <Review id={id} stale={effect?.stale === true} />
}

function ChangeText({ kind, questionId, question, answer }: Request) {
  return (
    <div className="max-w-md">
      {`${KIND_LABELS[kind]} `}
      <code className="text-xs text-muted-foreground">{questionId}</code>
      {' '}
      {kind === 'create' ? question : <Link to="/quiz/$id" params={{ id: questionId }} className="link">{question}</Link>}
      {answer && <p className="text-muted-foreground">{`✅ ${answer}`}</p>}
    </div>
  )
}

const QUIET = 'text-muted-foreground'

/** Under a waiting request's row, what approving it would change; nothing for an archive, which its row says whole. */
const effectBelow = ({ kind, effect }: Request) => {
  if (effect?.stale) return <p className={QUIET}>This question was edited after the request was made, so it can't be approved. Reject it and ask for a new one.</p>
  if (!effect?.changes.length) return kind === 'update' && effect && <p className={QUIET}>No difference with the question as it is now.</p>
  return (
    <dl className="flex flex-col gap-2 rounded-control bg-muted p-3 whitespace-pre-line">
      {effect.changes.map(({ field, removed, added }) => (
        <div key={field}>
          <dt className={QUIET}>{field}</dt>
          {removed.map(text => <dd key={text} className="text-danger"><del>{text}</del></dd>)}
          {added.map(text => <dd key={text} className="text-success"><ins className="no-underline">{text}</ins></dd>)}
        </div>
      ))}
    </dl>
  )
}

const column = columnsOf<Request>()
const columns = column.columns([
  column.accessor('createdAt', { header: 'When', sortFn: 'datetime', cell: ({ row }) => formatDateTime(row.original.createdAt) }),
  column.accessor('requester', { header: 'By', sortFn: 'text' }),
  column.display({ id: 'change', header: 'Change', cell: ({ row }) => <ChangeText {...row.original} /> }),
  column.accessor(statusText, { id: 'status', header: 'Status', sortFn: 'text', cell: ({ row }) => <Status {...row.original} /> }),
  column.display({ id: 'review', header: () => <span className="sr-only">Review</span>, cell: ({ row }) => <WaitingReview {...row.original} /> })
])

function Requests() {
  const orpc = useOrpc()
  const { data: requests } = useSuspenseQuery(orpc.quizRequests.queryOptions())
  const reviews = useCan()('reviewQuizChanges')
  return (
    <Page title="Quiz requests">
      <p className="max-w-prose">{reviews ? 'Changes to quiz questions that players asked for. The quiz uses one as soon as you approve it.' : 'Changes to quiz questions that you asked for. The quiz uses one as soon as a trainer approves it.'}</p>
      <DataTable columns={columns} data={requests} rowId={({ id }) => String(id)} noun="quiz change requests" detail={effectBelow} />
    </Page>
  )
}
