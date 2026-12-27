import { useStore } from '@tanstack/react-form'
import { withForm } from '@/components/ui/forms/form'
import { type SectionName, isInvalid, numberText } from './sections'
import { Dependent, SettingsSection } from './settingsSection'
import { type TrainerSettings, trainerForm } from './trainerForm'

const HOURS_BEFORE = 'hours before the training'

const summaryOf = ({ postsEnabled, reminderEnabled, reminderHoursBefore, cancelNoticeEnabled, cancelHoursBefore }: TrainerSettings['attendance']): string => {
  if (!postsEnabled) return 'Off. No announcement, reminder or alert'
  return [
    'Announced the day before',
    reminderEnabled ? `team reminded ${numberText(reminderHoursBefore)} h before` : 'no reminder',
    cancelNoticeEnabled ? `trainers alerted ${numberText(cancelHoursBefore)} h before` : 'no alert to the trainers'
  ].join(', ')
}

export const TrainingsSection = withForm({
  ...trainerForm,
  props: { opened: undefined as SectionName | undefined },
  render: function TrainingsSection({ form, opened }) {
    const attendance = useStore(form.store, ({ values }) => values.attendance)
    const errors = useStore(form.store, state => state.errors)
    return (
      <SettingsSection
        title="Trainings"
        name={attendance.postsEnabled ? 'trainings' : undefined}
        opened={opened}
        invalid={isInvalid(errors, ['attendance'])}
        summary={summaryOf(attendance)}
        toggle={<form.AppField name="attendance.postsEnabled">{field => <field.SwitchField label="Post trainings in the team chat" />}</form.AppField>}
      >
        <form.AppField name="attendance.reminderEnabled">{field => <field.CheckboxField label="Remind the team if players are missing" />}</form.AppField>
        <Dependent enabled={attendance.reminderEnabled} invalid={isInvalid(errors, ['attendance.reminderHoursBefore'])}>
          <form.AppField name="attendance.reminderHoursBefore">{field => <field.NumberField label="Reminder" unit={HOURS_BEFORE} />}</form.AppField>
        </Dependent>
        <form.AppField name="attendance.cancelNoticeEnabled">{field => <field.CheckboxField label="Alert the trainers if players are still missing" hint="It suggests cancelling. The bot never cancels by itself." />}</form.AppField>
        <Dependent enabled={attendance.cancelNoticeEnabled} invalid={isInvalid(errors, ['attendance.cancelHoursBefore'])}>
          <form.AppField name="attendance.cancelHoursBefore">{field => <field.NumberField label="Alert" unit={HOURS_BEFORE} />}</form.AppField>
        </Dependent>
        <form.AppField name="attendance.trainerRequestEnabled">{field => <field.CheckboxField label="Ask the trainers who can coach" />}</form.AppField>
      </SettingsSection>
    )
  }
})
