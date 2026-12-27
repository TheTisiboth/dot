import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { onPaper } from '../../../../.storybook/onPaper'
import { Labelled } from './labelled'
import { TimePicker } from './timePicker'

const meta: Meta<typeof TimePicker> = { title: 'Forms/TimePicker', component: TimePicker, decorators: [onPaper] }
export default meta

function Picked({ start }: { start: string }) {
  const [time, setTime] = useState(start)
  return <Labelled label="Start time"><TimePicker value={time} onPick={setTime} /></Labelled>
}

type Story = StoryObj<typeof TimePicker>

export const Default: Story = { render: () => <Picked start="19:30" /> }

/** A time saved off the quarters stays in the list. */
export const OffTheQuarters: Story = { render: () => <Picked start="20:05" /> }

export const Empty: Story = { render: () => <Picked start="" /> }
