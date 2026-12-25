import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from './button'
import { Panel, PanelButtons } from './panel'

const meta: Meta<typeof Panel> = { title: 'Design system/Panel', component: Panel }
export default meta

function Deletion() {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="danger" size="sm" aria-expanded={open} onClick={() => { setOpen(!open) }}>Delete</Button>
      {open && (
        <Panel label="Delete">
          <p className="w-full font-medium">Delete it for good?</p>
          <PanelButtons>
            <Button variant="danger" size="sm">Delete</Button>
            <Button variant="outline" size="sm" onClick={() => { setOpen(false) }}>Back</Button>
          </PanelButtons>
        </Panel>
      )}
    </div>
  )
}

export const Default: StoryObj<typeof Panel> = { render: () => <Deletion /> }
