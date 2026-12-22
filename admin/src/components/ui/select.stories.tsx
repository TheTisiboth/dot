import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Labelled } from './labelled'
import { type Option, Select } from './select'

const meta: Meta<typeof Select> = { title: 'Design system/Select', component: Select }
export default meta

function Picked({ label, options, placeholder, start = '' }: { label: string; options: Option[]; placeholder?: string; start?: string }) {
  const [value, setValue] = useState(start)
  return <Labelled label={label}><Select value={value} options={options} onPick={setValue} placeholder={placeholder} className="w-48" /></Labelled>
}

type Story = StoryObj<typeof Select>

export const Default: Story = { render: () => <Picked label="Level" options={[['easy', 'easy'], ['medium', 'medium'], ['hard', 'hard']]} start="medium" /> }

/** An option worth '' stands for "any" or "not known". */
export const WithBlankOption: Story = { render: () => <Picked label="Surface" options={[['', 'Not known yet'], ['grass', 'Grass'], ['sand', 'Sand']]} /> }

/** A status that is changed where it is shown. */
export const WithTone: Story = { render: () => <Select label="Our application" tone="warning" value="applied" options={[['applied', 'Applied'], ['confirmed', 'Confirmed']]} onPick={() => undefined} /> }

export const Placeholder: Story = { render: () => <Picked label="In charge" options={[['1', 'Alex'], ['2', 'Sam']]} placeholder="Pick someone" /> }
