import { revalidateLogic } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { useNavigate} from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { MODES, quizQuestionSchema } from '#contract'
import { useCan } from '@/lib/auth'
import { useAppForm } from '@/components/ui/form'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Group } from '@/components/ui/group'
import { errorText } from '@/lib/errors'
import { QUIZ_LEVEL_LABELS, QUIZ_MODE_LABELS } from './labels'
import { type ApiClient, type ApiOutputs, useOrpc } from '@/lib/orpc'

type Change = Parameters<ApiClient['submitQuizChange']>[0]
export type QuestionDraft = Extract<Change, { kind: 'create' }>['question']

/** What the server said of a submit: applied, waiting for a review, or why it refused. */
export const submitOutcome = (result: ApiOutputs['submitQuizChange'] | undefined, error: Error | null): string | undefined => {
  if (error) return errorText(error)
  if (!result) return undefined
  return 'applied' in result ? 'Saved: the quiz uses it from now on.' : `Sent to the trainers for review. Follow it under Quiz requests (request ${result.requested}).`
}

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
    // Errors wait for the first Add or Save, then go as each field is fixed
    validationLogic: revalidateLogic(),
    validators: { onDynamic: quizQuestionSchema },
    onSubmit: async ({ value }) => {
      await submit.mutateAsync(stored ? { kind: 'update', question: { ...value, id: stored.id }, baseVersion: stored.version } : { kind: 'create', question: value })
    }
  })
  const outcome = submitOutcome(submit.data, submit.error)

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-4">
        <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
          <Group title="The question">
            <form.AppField name="question">{field => <field.TextField label="Question" multiline />}</form.AppField>
            <form.AppField name="answer">{field => <field.TextField label="Right option" />}</form.AppField>
            <form.AppField name="wrong" mode="array">
              {options => (
                <div className="flex flex-col gap-3">
                  {options.state.value.map((_, index) => (
                    <div key={`wrong-${String(index)}`} className="flex items-start gap-2 *:first:min-w-0 *:first:grow">
                      <form.AppField name={`wrong[${index}]`}>{field => <field.TextField label={`Wrong option ${index + 1}`} />}</form.AppField>
                      <Button variant="danger" size="sm" className="mt-7" onClick={() => { options.removeValue(index) }}>Remove</Button>
                    </div>
                  ))}
                  <options.Errors />
                  <Button variant="outline" size="sm" className="self-start" onClick={() => { options.pushValue('') }}>
                    <Plus aria-hidden className="size-4" />
                    Add a wrong option
                  </Button>
                </div>
              )}
            </form.AppField>
            <form.AppField name="explanation">{field => <field.TextField label="Explanation" optional multiline />}</form.AppField>
          </Group>
          <Group title="About it">
            <form.AppField name="difficulty">{field => <field.SelectField label="Level" labels={QUIZ_LEVEL_LABELS} />}</form.AppField>
            <form.AppField name="modes">{field => <field.ChoicesField label="Indoor / outdoor" choices={MODES} labels={QUIZ_MODE_LABELS} />}</form.AppField>
            <form.AppField name="signal">{field => <field.CheckboxField label="Hand signal question" />}</form.AppField>
            <form.AppField name="ref">{field => <field.TextField label="WFDF rule number, e.g. 9.5.1" optional />}</form.AppField>
            <form.AppField name="source.title">{field => <field.TextField label="Source" />}</form.AppField>
            <form.AppField name="source.url">{field => <field.TextField label="Source link" />}</form.AppField>
          </Group>
        </div>
        <form.SubmitButton>{can('reviewQuizChanges') ? saveLabel : 'Send for review'}</form.SubmitButton>
        {outcome && (submit.error ? <Alert>{outcome}</Alert> : <p role="status" className="text-sm">{outcome}</p>)}
      </form.Form>
    </form.AppForm>
  )
}
