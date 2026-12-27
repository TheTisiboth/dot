import { type Meta, type StoryObj } from '@storybook/react-vite'
import { type ComponentProps, useState } from 'react'
import { nextMonth } from '../../../../.storybook/nextMonth'
import { onPaper } from '../../../../.storybook/onPaper'
import { DatePicker, type MonthDay, YearlyDatePicker } from './datePicker'
import { Labelled } from './labelled'

const meta: Meta<typeof DatePicker> = { title: 'Forms/DatePicker', component: DatePicker, decorators: [onPaper] }
export default meta

function Day({ label = 'First day', start = '', ...props }: { label?: string; start?: string } & Pick<ComponentProps<typeof DatePicker>, 'clearable' | 'from' | 'fallback'>) {
  const [day, setDay] = useState(start)
  return <Labelled label={label}><DatePicker value={day} onPick={setDay} {...props} /></Labelled>
}

function Yearly() {
  const [day, setDay] = useState<MonthDay>({ month: 10, day: 1 })
  return <Labelled label="Starts every year on"><YearlyDatePicker value={day} onPick={setDay} /></Labelled>
}

type Story = StoryObj<typeof DatePicker>

export const Default: Story = { render: () => <Day start={nextMonth(7)} /> }

/** An optional day: Clear brings it back to none. */
export const Clearable: Story = { render: () => <Day start={nextMonth(7)} clearable /> }

/** Days before another day cannot be picked, on top of those before today: the calendar opens on that day's month. */
export const From: Story = { render: () => <Day label="Last day" from={nextMonth(7)} /> }

/** Days before today cannot be picked, here as in every other. */
export const Empty: Story = { render: () => <Day clearable /> }

/** None stands for another day, shown until one is picked. */
export const Fallback: Story = { render: () => <Day label="Last day" clearable fallback={nextMonth(7)} /> }

/** `YearlyDatePicker`: a day and a month that come back every year, so no year and no 29 February. */
export const EveryYear: Story = { render: () => <Yearly /> }
