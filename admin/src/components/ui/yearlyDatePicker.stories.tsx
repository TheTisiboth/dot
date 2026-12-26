import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Labelled } from './labelled'
import { type MonthDay, YearlyDatePicker } from './yearlyDatePicker'

const meta: Meta<typeof YearlyDatePicker> = { title: 'Design system/YearlyDatePicker', component: YearlyDatePicker }
export default meta

function Yearly() {
  const [day, setDay] = useState<MonthDay>({ month: 10, day: 1 })
  return <Labelled label="Starts every year on"><YearlyDatePicker value={day} onPick={setDay} /></Labelled>
}

/** A day and a month that come back every year: no year, no 29 February. */
export const EveryYear: StoryObj<typeof YearlyDatePicker> = { render: () => <Yearly /> }
