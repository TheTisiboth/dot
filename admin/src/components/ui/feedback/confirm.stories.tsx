import { type Meta, type StoryObj } from '@storybook/react-vite'
import { type ComponentProps, useState } from 'react'
import { Button } from '@/components/ui/actions/button'
import { Confirm } from './confirm'

/** Open at first; either answer closes it, and the button opens it again. */
function Asked(props: ComponentProps<typeof Confirm>) {
  const [open, setOpen] = useState(true)
  const close = () => { setOpen(false) }
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant={props.danger ? 'danger' : 'outline'} size="sm" aria-expanded={open} onClick={() => { setOpen(!open) }}>{props.label}</Button>
      {open && <Confirm {...props} onConfirm={close} onBack={close} />}
    </div>
  )
}

const meta: Meta<typeof Confirm> = {
  title: 'Feedback/Confirm',
  component: Confirm,
  args: { label: 'Archive', question: 'Archive this question? The quiz will no longer pick it.', pending: false, error: null },
  render: args => <Asked {...args} />
}
export default meta

export const Default: StoryObj<typeof Confirm> = {}

/** No way back: in red. */
export const Danger: StoryObj<typeof Confirm> = { args: { label: 'Delete', question: 'Delete it for good?', danger: true } }

export const Refused: StoryObj<typeof Confirm> = { args: { error: new Error('Someone else changed it') } }
