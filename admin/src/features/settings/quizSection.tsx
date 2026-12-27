import { useStore } from '@tanstack/react-form'
import { withForm } from '@/components/ui/forms/form'
import { type SectionName, isInvalid } from './sections'
import { SettingsSection } from './settingsSection'
import { trainerForm } from './trainerForm'

export const QuizSection = withForm({
  ...trainerForm,
  props: { opened: undefined as SectionName | undefined },
  render: function QuizSection({ form, opened }) {
    const enabled = useStore(form.store, ({ values }) => values.rulesQuiz.enabled)
    const errors = useStore(form.store, state => state.errors)
    return (
      <SettingsSection
        title="Rules quiz"
        name={enabled ? 'quiz' : undefined}
        opened={opened}
        invalid={isInvalid(errors, ['rulesQuiz'])}
        summary={enabled ? 'A question the day before each training, at its time' : 'Off. No question'}
        toggle={<form.AppField name="rulesQuiz.enabled">{field => <field.SwitchField label="Post quiz questions" />}</form.AppField>}
      >
        <form.AppField name="rulesQuiz.answerDelayMinutes">{field => <field.NumberField label="Give the answer" unit="minutes after the question" />}</form.AppField>
        <form.AppField name="rulesQuiz.signalsEveryOther">{field => <field.CheckboxField label="Every other question is a hand signal" />}</form.AppField>
        <form.AppField name="rulesQuiz.requestNoticesEnabled">{field => <field.CheckboxField label="Tell the trainer chat when someone asks to change a question" />}</form.AppField>
      </SettingsSection>
    )
  }
})
