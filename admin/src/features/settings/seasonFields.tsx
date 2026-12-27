import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/actions/button'
import { withForm } from '@/components/ui/forms/form'
import { type Season } from './season'
import { trainerForm } from './trainerForm'

const options = { ...trainerForm, props: { season: 'winter' as Season } }

/** The days and times of a season's trainings. */
const PracticeFields = withForm({
  ...options,
  render: function PracticeFields({ form, season }) {
    return (
      <form.AppField name={`seasons.${season}.practices`} mode="array">
        {practices => (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium">Weekly trainings</legend>
            {practices.state.value.map((_, index) => (
              <div key={`practice-${String(index)}`} className="flex flex-wrap items-end gap-3">
                <form.AppField name={`seasons.${season}.practices[${index}].day`}>{field => <field.WeekdayField label="Day" />}</form.AppField>
                <form.AppField name={`seasons.${season}.practices[${index}].time`}>{field => <field.TimeOfDayField label="Start time" />}</form.AppField>
                <Button variant="danger" size="sm" onClick={() => { practices.removeValue(index) }}>Remove</Button>
              </div>
            ))}
            <practices.Errors />
            <Button variant="outline" size="sm" icon={Plus} className="self-start" onClick={() => { practices.pushValue({ day: 0, time: { hour: 19, minute: 0 } }) }}>Add a weekly training</Button>
          </fieldset>
        )}
      </form.AppField>
    )
  }
})

/** When a season starts, its trainings, and what they need. */
export const SeasonFields = withForm({
  ...options,
  render: function SeasonFields({ form, season }) {
    return (
      <>
        <form.AppField name={`seasons.${season}.startDate`}>{field => <field.YearlyDateField label="Starts every year on" hint="The season runs until the other one starts." />}</form.AppField>
        <PracticeFields key={season} form={form} season={season} />
        <form.AppField name={`seasons.${season}.location.name`}>{field => <field.TextField label="Place" />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.url`}>{field => <field.TextField label="Map link" optional />}</form.AppField>
        <form.AppField name={`seasons.${season}.minAttendance`}>{field => <field.NumberField label="Players needed" hint="With fewer, the bot reminds the team, then alerts the trainers." />}</form.AppField>
        <form.AppField name={`seasons.${season}.throwingMinutesBefore`}>{field => <field.NumberField label="Throwing starts" unit="minutes before the training" hint="0 for no throwing." />}</form.AppField>
        <form.AppField name={`seasons.${season}.keyRequestEnabled`}>{field => <field.CheckboxField label="Ask who brings the hall key" />}</form.AppField>
      </>
    )
  }
})
