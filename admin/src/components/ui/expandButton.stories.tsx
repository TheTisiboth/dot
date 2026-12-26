import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { ExpandButton } from './expandButton'

const meta: Meta<typeof ExpandButton> = { title: 'Design system/ExpandButton', component: ExpandButton }
export default meta

function Opening() {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col items-start gap-3">
      <ExpandButton open={open} setOpen={setOpen}>Add a training</ExpandButton>
      {open && <p>What it opens.</p>}
    </div>
  )
}

export const Default: StoryObj<typeof ExpandButton> = { render: () => <Opening /> }
