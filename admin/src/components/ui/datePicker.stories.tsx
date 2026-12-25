import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { DatePicker, type MonthDay, YearlyDatePicker } from './datePicker'
import { Labelled } from './labelled'

const meta: Meta<typeof DatePicker> = { title: 'Design system/DatePicker', component: DatePicker }
export default meta

function Day({ start, clearable = false }: { start: string; clearable?: boolean }) {
  const [day, setDay] = useState(start)
  return <Labelled label="First day"><DatePicker value={day} onPick={setDay} clearable={clearable} /></Labelled>
}

function Yearly() {
  const [day, setDay] = useState<MonthDay>({ month: 10, day: 1 })
  return <Labelled label="Starts every year on"><YearlyDatePicker value={day} onPick={setDay} /></Labelled>
}

type Story = StoryObj<typeof DatePicker>

export const Default: Story = { render: () => <Day start="2027-03-07" /> }

/** An optional day: Clear brings it back to none. */
export const Clearable: Story = { render: () => <Day start="2027-03-07" clearable /> }

/** Days before today cannot be picked. */
export const NotPast: Story = { render: () => <Labelled label="First day"><DatePicker value="" onPick={() => undefined} notPast /></Labelled> }

/** Days before another day cannot be picked: the calendar opens on that day's month. */
export const From: Story = { render: () => <Labelled label="Last day"><DatePicker value="" onPick={() => undefined} from="2027-03-07" /></Labelled> }

export const Empty: Story = { render: () => <Day start="" clearable /> }

/** None stands for another day, shown until one is picked. */
export const Fallback: Story = { render: () => <Labelled label="Last day"><DatePicker value="" onPick={() => undefined} clearable fallback="2027-03-07" /></Labelled> }

/** A day and a month that come back every year: no year, no 29 February. */
export const EveryYear: Story = { render: () => <Yearly /> }
