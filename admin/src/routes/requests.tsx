import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useCan } from '@/auth'
import { DataTable, columnsOf, tableSearch } from '@/components/dataTable'
import { buttonVariants } from '@/components/ui/button'
import { formatDateTime } from '@/format'
import { type Orpc } from '@/orpc'

export const Route = createFileRoute('/requests')({
  validateSearch: tableSearch,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
  component: Requests
})

type Request = Awaited<ReturnType<Orpc['quizRequests']['call']>>[number]

const KIND_LABELS = { create: 'New', update: 'Edit', archive: 'Archive', unarchive: 'Unarchive' }
const STATUS_LABELS = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected' }

const errorText = (error: Error): string => {
  const issues = error instanceof ORPCError ? (error.data as { issues?: { message: string }[] } | undefined)?.issues : undefined
  return issues?.map(({ message }) => message).join(', ') ?? error.message
}

/** A reviewer's Approve, unless it could only fail, and Reject with the reason the requester will read. */
function Review({ id, stale }: { id: number; stale: boolean }) {
  const { orpc, queryClient } = Route.useRouteContext()
  const review = useMutation(orpc.reviewQuizRequest.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  return (
    <form
      action={form => { review.mutate({ id, decision: 'reject', reason: String(form.get('reason') ?? '') }) }}
      className="flex flex-wrap items-center gap-2"
    >
      {!stale && <button type="button" disabled={review.isPending} onClick={() => { review.mutate({ id, decision: 'approve' }) }} className={buttonVariants({ size: 'sm' })}>Approve</button>}
      <input name="reason" aria-label="Why you reject it" placeholder="Why you reject it" className="h-8 rounded-md border border-border px-2 text-sm" />
      <button type="submit" disabled={review.isPending} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Reject</button>
      {review.error && <p role="alert" className="w-full text-red-700">{errorText(review.error)}</p>}
    </form>
  )
}

const statusText = ({ status, reason }: Request): string => reason ? `${STATUS_LABELS[status]}: ${reason}` : STATUS_LABELS[status]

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
      {kind === 'create' ? question : <Link to="/quiz/$id" params={{ id: questionId }} className="hover:underline">{question}</Link>}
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
    <dl className="flex flex-col gap-2 rounded-md bg-muted p-3 whitespace-pre-line">
      {effect.changes.map(({ field, removed, added }) => (
        <div key={field}>
          <dt className={QUIET}>{field}</dt>
          {removed.map(text => <dd key={text} className="text-red-700"><del>{text}</del></dd>)}
          {added.map(text => <dd key={text} className="text-green-800"><ins className="no-underline">{text}</ins></dd>)}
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
  column.accessor(statusText, { id: 'status', header: 'Status', sortFn: 'text' }),
  column.display({ id: 'review', header: () => <span className="sr-only">Review</span>, cell: ({ row }) => <WaitingReview {...row.original} /> })
])

function Requests() {
  const { orpc } = Route.useRouteContext()
  const { data: requests } = useSuspenseQuery(orpc.quizRequests.queryOptions())
  return <DataTable columns={columns} data={requests} rowId={({ id }) => String(id)} noun="quiz change requests" detail={effectBelow} />
}
