import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { z } from 'zod'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { Panel } from './panel'

const meta: Meta<typeof Panel> = { title: 'Layout/Panel', component: Panel }
export default meta

function TrainingFields({ onDone }: { onDone: () => void }) {
  const form = useAppForm({ defaultValues: { time: '19:30', place: '' }, ...checkedBy(z.object({ time: z.string(), place: z.string().min(1, 'Say where it is') })), onSubmit: onDone })
  return (
    <form.AppForm>
      <form.PanelForm action="Add the training" pending={false} onBack={onDone}>
        <form.AppField name="time">{field => <field.TimeField label="Start time" />}</form.AppField>
        <form.AppField name="place">{field => <field.TextField label="Place" />}</form.AppField>
      </form.PanelForm>
    </form.AppForm>
  )
}

function AddTraining() {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col items-start gap-3">
      <ExpandButton open={open} setOpen={setOpen}>Add a training</ExpandButton>
      {open && (
        <Panel label="Add a training">
          <p className="w-full font-medium">Add a training on a day without one.</p>
          <TrainingFields onDone={() => { setOpen(false) }} />
        </Panel>
      )}
    </div>
  )
}

/** It takes the focus once open, and gives it back to its button; without a place, it says so and stays. */
export const Default: StoryObj<typeof Panel> = { render: () => <AddTraining /> }
