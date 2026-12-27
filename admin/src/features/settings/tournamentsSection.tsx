import { useStore } from '@tanstack/react-form'
import { withForm } from '@/components/ui/forms/form'
import { type SectionName, isInvalid, numberText } from './sections'
import { Dependent, SettingsSection } from './settingsSection'
import { type TrainerSettings, trainerForm } from './trainerForm'

const summaryOf = ({ postsEnabled, deadlineReminderEnabled, reminderDaysBefore }: TrainerSettings['tournaments']): string => {
  if (!postsEnabled) return 'Off. No post, no reminder to apply'
  return deadlineReminderEnabled ? `Posted when added, team reminded to apply ${numberText(reminderDaysBefore)} days before the deadline` : 'Posted when added, no reminder to apply'
}

export const TournamentsSection = withForm({
  ...trainerForm,
  props: { opened: undefined as SectionName | undefined },
  render: function TournamentsSection({ form, opened }) {
    const tournaments = useStore(form.store, ({ values }) => values.tournaments)
    const errors = useStore(form.store, state => state.errors)
    return (
      <SettingsSection
        title="Tournaments"
        name={tournaments.postsEnabled ? 'tournaments' : undefined}
        opened={opened}
        invalid={isInvalid(errors, ['tournaments'])}
        summary={summaryOf(tournaments)}
        toggle={<form.AppField name="tournaments.postsEnabled">{field => <field.SwitchField label="Post new tournaments" />}</form.AppField>}
      >
        <form.AppField name="tournaments.deadlineReminderEnabled">{field => <field.CheckboxField label="Remind the team to apply" hint="Only while the team has not applied yet." />}</form.AppField>
        <Dependent enabled={tournaments.deadlineReminderEnabled} invalid={isInvalid(errors, ['tournaments.reminderDaysBefore'])}>
          <form.AppField name="tournaments.reminderDaysBefore">{field => <field.NumberField label="Reminder" unit="days before the deadline" />}</form.AppField>
        </Dependent>
      </SettingsSection>
    )
  }
})
