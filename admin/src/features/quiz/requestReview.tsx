import { useMutation } from '@tanstack/react-query'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Button } from '@/components/ui/button'
import { useAppForm } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Refusal } from '@/components/ui/refusal'
import { useOrpc } from '@/lib/orpc'

/** A reviewer's Approve, unless it could only fail, and Reject with the reason the requester will read. */
export function RequestReview({ id, stale }: { id: number; stale: boolean }) {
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
