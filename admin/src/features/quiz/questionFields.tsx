import { Plus } from 'lucide-react'
import { MODES, quizQuestionSchema } from '#contract'
import { Button } from '@/components/ui/actions/button'
import { checkedBy, withForm } from '@/components/ui/forms/form'
import { FieldGroup } from '@/components/ui/forms/fieldGroup'
import { type ApiClient } from '@/lib/orpc'
import { QUIZ_LEVEL_LABELS, QUIZ_MODE_LABELS } from './labels'

type Change = Parameters<ApiClient['submitQuizChange']>[0]
export type QuestionDraft = Extract<Change, { kind: 'create' }>['question']

export const NEW_QUESTION: QuestionDraft = {
  difficulty: 'easy',
  modes: ['outdoor', 'indoor'],
  question: '',
  answer: '',
  wrong: [''],
  source: { title: '', url: '' },
  signal: false
}

const options = { defaultValues: NEW_QUESTION, ...checkedBy(quizQuestionSchema) }

/** What the poll asks, its options and what the answer explains. */
export const PollFields = withForm({
  ...options,
  render: function PollFields({ form }) {
    return (
      <FieldGroup title="The question">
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
              <Button variant="outline" size="sm" icon={Plus} className="self-start" onClick={() => { options.pushValue('') }}>Add a wrong option</Button>
            </div>
          )}
        </form.AppField>
        <form.AppField name="explanation">{field => <field.TextField label="Explanation" optional multiline />}</form.AppField>
      </FieldGroup>
    )
  }
})

/** When the quiz picks it, and where it comes from. */
export const AboutFields = withForm({
  ...options,
  render: function AboutFields({ form }) {
    return (
      <FieldGroup title="About it">
        <form.AppField name="difficulty">{field => <field.SelectField label="Level" labels={QUIZ_LEVEL_LABELS} />}</form.AppField>
        <form.AppField name="modes">{field => <field.ChoicesField label="Indoor / outdoor" choices={MODES} labels={QUIZ_MODE_LABELS} />}</form.AppField>
        <form.AppField name="signal">{field => <field.CheckboxField label="Hand signal question" />}</form.AppField>
        <form.AppField name="ref">{field => <field.TextField label="WFDF rule number, e.g. 9.5.1" optional />}</form.AppField>
        <form.AppField name="source.title">{field => <field.TextField label="Source" />}</form.AppField>
        <form.AppField name="source.url">{field => <field.TextField label="Source link" />}</form.AppField>
      </FieldGroup>
    )
  }
})
