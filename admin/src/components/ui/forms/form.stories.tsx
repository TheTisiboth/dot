import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { z } from 'zod'
import { nextMonth } from '../../../../.storybook/nextMonth'
import { checkedBy, useAppForm } from './form'
import { FieldGroup } from './fieldGroup'

const meta: Meta = { title: 'Forms/Form' }
export default meta

const MEMBERS = [{ id: 1, name: 'Sam' }, { id: 2, name: 'Kim' }]
const DAY = { month: 4, day: 1 }

/** Every field a form can have. */
function AllFields() {
  const [saved, setSaved] = useState(false)
  const form = useAppForm({
    defaultValues: { name: 'Goose Cup', day: nextMonth(7), fee: 12, level: 'easy', side: 'offence', surface: '', members: [1], goals: ['Score'], modes: ['indoor'], signal: true, on: true, at: { hour: 19, minute: 30 }, start: '19:30', from: DAY, weekday: 3 },
    onSubmit: () => { setSaved(true) }
  })
  return (
    <form.AppForm>
      <form.Form className="flex max-w-lg flex-col gap-4">
        <FieldGroup title="A form">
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
        </FieldGroup>
        <form.SubmitButton>Save</form.SubmitButton>
        {saved && <p role="status">Saved</p>}
      </form.Form>
    </form.AppForm>
  )
}

export const Default: StoryObj = { render: () => <AllFields /> }

function RequiredFields() {
  const [saved, setSaved] = useState(false)
  const form = useAppForm({ defaultValues: { name: '', website: '' }, ...checkedBy(z.object({ name: z.string().min(1, 'Give it a name'), website: z.url('Not a link') })), onSubmit: () => { setSaved(true) } })
  return (
    <form.AppForm>
      <form.Form className="flex max-w-lg flex-col gap-4">
        <FieldGroup title="The tournament">
          <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
          <form.AppField name="website">{field => <field.TextField label="Website" type="url" />}</form.AppField>
        </FieldGroup>
        <form.SubmitButton>Save</form.SubmitButton>
        {saved && <p role="status">Saved</p>}
      </form.Form>
    </form.AppForm>
  )
}

/** Save says what is missing and leads to it; each message goes once its field is right. */
export const Refused: StoryObj = { render: () => <RequiredFields /> }
