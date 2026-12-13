import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { buttonVariants } from '@/components/ui/button'
import { formatDateTime } from '@/format'
import { type Orpc } from '@/orpc'

export const Route = createFileRoute('/requests')({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
  component: Requests
})

type Request = Awaited<ReturnType<Orpc['quizRequests']['call']>>[number]

const KIND_LABELS = { create: 'New', update: 'Edit', archive: 'Archive' }
const STATUS_LABELS = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected' }

const errorText = (error: Error): string => {
  const issues = error instanceof ORPCError ? (error.data as { issues?: { message: string }[] } | undefined)?.issues : undefined
  return issues?.map(({ message }) => message).join(', ') ?? error.message
}

/** A reviewer's Approve, and Reject with the reason the requester will read. */
function Review({ id }: { id: number }) {
  const { orpc, queryClient } = Route.useRouteContext()
  const review = useMutation(orpc.reviewQuizRequest.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  return (
    <form
      action={form => { review.mutate({ id, decision: 'reject', reason: String(form.get('reason') ?? '') }) }}
      className="flex flex-wrap items-center gap-2"
    >
      <button type="button" disabled={review.isPending} onClick={() => { review.mutate({ id, decision: 'approve' }) }} className={buttonVariants({ size: 'sm' })}>Approve</button>
      <input name="reason" aria-label="Reason" placeholder="Reason" className="h-8 rounded-md border border-border px-2 text-sm" />
      <button type="submit" disabled={review.isPending} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Reject</button>
      {review.error && <p role="alert" className="w-full text-red-700">{errorText(review.error)}</p>}
    </form>
  )
}

function Requests() {
  const { orpc } = Route.useRouteContext()
  const { data: requests } = useSuspenseQuery(orpc.quizRequests.queryOptions())
  const { data: me } = useSuspenseQuery(orpc.me.queryOptions())
  if (requests.length === 0) return <p className="text-sm text-muted-foreground">No quiz change request yet.</p>
  const row = ({ id, kind, questionId, question, requester, status, reason, createdAt }: Request) => (
    <tr key={id} className="border-b border-border align-top">
      <td className="py-2">{formatDateTime(createdAt)}</td>
      <td>{requester}</td>
      <td>
        {`${KIND_LABELS[kind]} `}
        {kind === 'create' ? <code>{questionId}</code> : <Link to="/quiz/$id" params={{ id: questionId }} className="underline">{questionId}</Link>}
        {question && <p className="max-w-md text-muted-foreground">{`${question.question} ✅ ${question.answer}`}</p>}
      </td>
      <td>{reason ? `${STATUS_LABELS[status]}: ${reason}` : STATUS_LABELS[status]}</td>
      <td>{status === 'pending' && me.roles.includes('trainer') && <Review id={id} />}</td>
    </tr>
  )
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-border">
          <th className="py-2">When</th>
          <th>By</th>
          <th>Change</th>
          <th>Status</th>
          <th><span className="sr-only">Review</span></th>
        </tr>
      </thead>
      <tbody>{requests.map(row)}</tbody>
    </table>
  )
}
