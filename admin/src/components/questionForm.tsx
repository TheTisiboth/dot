import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useNavigate, useRouteContext } from '@tanstack/react-router'
import { quizQuestionSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { buttonVariants } from '@/components/ui/button'
import { type ApiClient } from '@/orpc'

type Change = Parameters<ApiClient['submitQuizChange']>[0]
export type QuestionDraft = Extract<Change, { kind: 'create' }>['question']
type Submitted = Awaited<ReturnType<ApiClient['submitQuizChange']>>

/** What the server said of a submit: applied, waiting for a review, or why it refused. */
export const submitOutcome = (result: Submitted | undefined, error: Error | null): string | undefined => {
  if (error) {
    const issues = error instanceof ORPCError ? (error.data as { issues?: { message: string }[] } | undefined)?.issues : undefined
    return issues?.map(({ message }) => message).join(', ') ?? error.message
  }
  if (!result) return undefined
  return 'applied' in result ? 'Saved: the next quiz uses it.' : `Sent for review (request ${result.requested}).`
}

/** Create (no `baseVersion`) or edit a question, validated as the bot validates it; a user's goes to review. */
export function QuestionForm({ draft, baseVersion }: { draft: QuestionDraft; baseVersion?: number }) {
  const { orpc, queryClient } = useRouteContext({ from: '__root__' })
  const navigate = useNavigate()
  const { data: me } = useSuspenseQuery(orpc.me.queryOptions())
  const saveLabel = baseVersion === undefined ? 'Create' : 'Save'
  const submit = useMutation(orpc.submitQuizChange.mutationOptions({
    onSuccess: async (result, change) => {
      await queryClient.invalidateQueries({ queryKey: orpc.key() })
      if ('requested' in result) await navigate({ to: '/requests' })
      else if (change.kind !== 'archive') await navigate({ to: '/quiz/$id', params: { id: change.question.id } })
    }
  }))
  const form = useAppForm({
    defaultValues: draft,
    validators: { onChange: quizQuestionSchema },
    onSubmit: async ({ value }) => {
      await submit.mutateAsync(baseVersion === undefined ? { kind: 'create', question: value } : { kind: 'update', question: value, baseVersion })
    }
  })
  const outcome = submitOutcome(submit.data, submit.error)

  return (
    <form
      className="flex max-w-xl flex-col gap-3"
      onSubmit={event => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="id">{field => <field.TextField label="Id (never changes once posted)" disabled={baseVersion !== undefined} />}</form.AppField>
      <form.AppField name="difficulty">{field => <field.SelectField label="Level" options={['easy', 'medium', 'hard']} />}</form.AppField>
      <form.AppField name="modes">{field => <field.ChoicesField label="Modes" choices={['outdoor', 'indoor']} />}</form.AppField>
      <form.AppField name="question">{field => <field.TextAreaField label="Question" />}</form.AppField>
      <form.AppField name="answer">{field => <field.TextField label="Right option" />}</form.AppField>
      <form.AppField name="wrong" mode="array">
        {options => (
          <div className="flex flex-col gap-2">
            {options.state.value.map((_, index) => (
              <div key={`wrong-${String(index)}`} className="flex items-end gap-2">
                <form.AppField name={`wrong[${index}]`}>{field => <field.TextField label={`Wrong option ${index + 1}`} />}</form.AppField>
                <button type="button" onClick={() => { options.removeValue(index) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Remove</button>
              </div>
            ))}
            <options.Errors />
            <button type="button" onClick={() => { options.pushValue('') }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Add a wrong option</button>
          </div>
        )}
      </form.AppField>
      <form.AppField name="explanation">{field => <field.TextAreaField label="Explanation" optional />}</form.AppField>
      <form.AppField name="ref">{field => <field.TextField label="WFDF rule (e.g. 9.5.1)" optional />}</form.AppField>
      <form.AppField name="source.title">{field => <field.TextField label="Source" />}</form.AppField>
      <form.AppField name="source.url">{field => <field.TextField label="Source link" />}</form.AppField>
      <form.AppField name="signal">{field => <field.CheckboxField label="Hand signal question" />}</form.AppField>
      <form.Subscribe selector={state => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => <button type="submit" disabled={!canSubmit || isSubmitting} className={buttonVariants()}>{me.roles.includes('trainer') ? saveLabel : 'Send for review'}</button>}
      </form.Subscribe>
      {outcome && <p role={submit.error ? 'alert' : 'status'} className={submit.error ? 'text-sm text-red-700' : 'text-sm'}>{outcome}</p>}
    </form>
  )
}
