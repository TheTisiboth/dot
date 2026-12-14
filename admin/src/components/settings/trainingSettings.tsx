import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { trainingSettingsSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { Group } from '@/components/settings/group'
import { Button } from '@/components/ui/button'
import { fieldErrorsText } from '@/errors'

export const TRAINING_TABS = ['attendance', 'winter', 'summer'] as const
export type TrainingTab = typeof TRAINING_TABS[number]
type Season = Exclude<TrainingTab, 'attendance'>

/** One tab of the training settings; Save sends them all. */
export function TrainingSettings({ tab }: { tab: TrainingTab }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const { data: settings } = useSuspenseQuery(orpc.trainingSettings.queryOptions())
  const save = useMutation(orpc.updateTrainingSettings.mutationOptions())
  const form = useAppForm({
    defaultValues: settings,
    validators: { onChange: trainingSettingsSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })

  const seasonFields = (season: Season) => (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Group title="Season">
        <form.AppField name={`seasons.${season}.startDate`}>{field => <field.YearlyDateField label="Starts every year on" hint="The season runs until the other one starts." />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.name`}>{field => <field.TextField label="Place" />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.url`}>{field => <field.TextField label="Map link" optional />}</form.AppField>
        <form.AppField name={`seasons.${season}.minAttendance`}>{field => <field.NumberField label="Players needed" hint="With fewer, the bot reminds the team, then alerts the trainers." />}</form.AppField>
        <form.AppField name={`seasons.${season}.throwingMinutesBefore`}>{field => <field.NumberField label="Throwing starts" unit="minutes before the training" hint="0 for no throwing." />}</form.AppField>
        <form.AppField name={`seasons.${season}.keyRequestEnabled`}>{field => <field.CheckboxField label="Ask who brings the hall key" />}</form.AppField>
      </Group>
      <Group title="Weekly trainings">
        <form.AppField name={`seasons.${season}.practices`} mode="array">
          {practices => (
            <>
              {practices.state.value.map(({ day }, index) => (
                <div key={day} className="flex flex-wrap items-end gap-3">
                  <form.AppField name={`seasons.${season}.practices[${index}].day`}>{field => <field.WeekdayField label="Day" />}</form.AppField>
                  <form.AppField name={`seasons.${season}.practices[${index}].time`}>{field => <field.TimeField label="Start time" />}</form.AppField>
                  <Button variant="ghost" size="sm" onClick={() => { practices.removeValue(index) }}>Remove</Button>
                </div>
              ))}
              <practices.Errors />
              <Button variant="ghost" size="sm" onClick={() => { practices.pushValue({ day: 0, time: { hour: 19, minute: 0 } }) }}>Add a weekly training</Button>
            </>
          )}
        </form.AppField>
      </Group>
    </div>
  )

  return (
    <form.AppForm>
      <form.SavedForm needs="editTrainingSettings" saved={save.isSuccess} refused={save.error ? fieldErrorsText(save.error) : undefined}>
        {tab === 'attendance'
          ? (
              <Group title="Reminders">
                <form.AppField name="attendance.reminderHoursBefore">{field => <field.NumberField label="Remind the team if players are missing" unit="hours before the training" />}</form.AppField>
                <form.AppField name="attendance.cancelHoursBefore">{field => <field.NumberField label="Alert the trainers if players are still missing" unit="hours before the training" hint="It suggests cancelling. The bot never cancels by itself." />}</form.AppField>
              </Group>
            )
          : seasonFields(tab)}
      </form.SavedForm>
    </form.AppForm>
  )
}
