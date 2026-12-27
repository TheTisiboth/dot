import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { quizQuestionSchema } from '#contract'
import { Alert } from '@/components/ui/feedback/alert'
import { Columns } from '@/components/ui/layout/columns'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { useCan } from '@/lib/auth'
import { useOrpc } from '@/lib/orpc'
import { AboutFields, PollFields, type QuestionDraft } from './questionFields'
import { submitOutcome } from './submitOutcome'

/** Create a question, or edit the `stored` one, validated as the bot validates it; a user's goes to review. */
export function QuestionForm({ draft, stored }: { draft: QuestionDraft; stored?: { id: string; version: number } }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const can = useCan()
  const saveLabel = stored ? 'Save' : 'Add the question'
  const submit = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: async result => {
      if ('requested' in result) await navigate({ to: '/requests' })
      else await navigate({ to: '/quiz/$id', params: { id: result.applied } })
    }
  }))
  const form = useAppForm({
    defaultValues: draft,
    ...checkedBy(quizQuestionSchema),
    onSubmit: async ({ value }) => {
      await submit.mutateAsync(stored ? { kind: 'update', question: { ...value, id: stored.id }, baseVersion: stored.version } : { kind: 'create', question: value })
    }
  })
  const outcome = submitOutcome(submit.data, submit.error)

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-4">
        <Columns widths="wideFirst">
          <PollFields form={form} />
          <AboutFields form={form} />
        </Columns>
        <form.SubmitButton>{can('reviewQuizChanges') ? saveLabel : 'Send for review'}</form.SubmitButton>
        {outcome && (submit.error ? <Alert>{outcome}</Alert> : <p role="status" className="text-sm">{outcome}</p>)}
      </form.Form>
    </form.AppForm>
  )
}
