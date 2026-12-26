import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useAppForm } from './form'
import { Group } from './group'

const meta: Meta = { title: 'Design system/Form' }
export default meta

const MEMBERS = [{ id: 1, name: 'Sam' }, { id: 2, name: 'Kim' }]
const DAY = { month: 4, day: 1 }

/** Every field a form can have. */
function AllFields() {
  const form = useAppForm({
    defaultValues: { name: 'Goose Cup', day: '2026-10-07', fee: 12, level: 'easy', side: 'offence', surface: '', members: [1], goals: ['Score'], modes: ['indoor'], signal: true, on: true, at: { hour: 19, minute: 30 }, start: '19:30', from: DAY, weekday: 3 }
  })
  return (
    <form.AppForm>
      <form.Form className="flex max-w-lg flex-col gap-4">
        <Group title="A form">
          <form.AppField name="name">{field => <field.TextField label="Name" hint="As on its website" />}</form.AppField>
          <form.AppField name="day">{field => <field.DateField label="Day" />}</form.AppField>
          <form.AppField name="fee">{field => <field.NumberField label="Fee" unit="€" />}</form.AppField>
          <form.AppField name="level">{field => <field.SelectField label="Level" labels={{ easy: 'Easy', hard: 'Hard' }} />}</form.AppField>
          <form.AppField name="side">{field => <field.RadioField legend="Side" labels={{ offence: 'Offence', defence: 'Defence' }} />}</form.AppField>
          <form.AppField name="surface">{field => <field.OptionalSelectField label="Surface" labels={{ grass: 'Grass' }} />}</form.AppField>
          <form.AppField name="members">{field => <field.MembersField label="Captains" members={MEMBERS} hint="One or two" />}</form.AppField>
          <form.AppField name="goals">{field => <field.LinesField label="Goals" hint="One a line" />}</form.AppField>
          <form.AppField name="modes">{field => <field.ChoicesField label="Mode" choices={['indoor', 'outdoor']} />}</form.AppField>
          <form.AppField name="signal">{field => <field.CheckboxField label="Hand signal" />}</form.AppField>
          <form.AppField name="on">{field => <field.SwitchField label="Quiz" />}</form.AppField>
          <form.AppField name="at">{field => <field.TimeOfDayField label="Time" />}</form.AppField>
          <form.AppField name="start">{field => <field.TimeField label="Start" />}</form.AppField>
          <form.AppField name="from">{field => <field.YearlyDateField label="From" />}</form.AppField>
          <form.AppField name="weekday">{field => <field.WeekdayField label="Weekday" />}</form.AppField>
        </Group>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  )
}

export const Default: StoryObj = { render: () => <AllFields /> }
