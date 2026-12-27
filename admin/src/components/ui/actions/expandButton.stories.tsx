import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/ui/feedback/confirm'
import { ExpandButton } from './expandButton'

const meta: Meta<typeof ExpandButton> = { title: 'Actions/ExpandButton', component: ExpandButton }
export default meta

function Deletion() {
  const [open, setOpen] = useState(false)
  const close = () => { setOpen(false) }
  return (
    <div className="flex flex-col items-start gap-3">
      <ExpandButton variant="danger" icon={Trash2} open={open} setOpen={setOpen}>Delete</ExpandButton>
      {open && <Confirm danger label="Delete the tactic" question="Delete it for good?" pending={false} error={null} onConfirm={close} onBack={close} />}
    </div>
  )
}

export const Default: StoryObj<typeof ExpandButton> = { render: () => <Deletion /> }
