import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Archive, Check, Maximize, Pencil, X } from 'lucide-react'
import { onPaper } from '../../../../.storybook/onPaper'
import { ActionIcon } from './actionIcon'
import { Button } from './button'

const meta: Meta<typeof ActionIcon> = { title: 'Actions/ActionIcon', component: ActionIcon, decorators: [onPaper] }
export default meta
type Story = StoryObj<typeof ActionIcon>

/** What can be done to a row of a table; each says its name on hover or focus. */
export const InATableRow: Story = {
  render: () => (
    <div className="flex w-full items-center gap-2">
      <span className="grow">What is a pick?</span>
      <Button variant="outline" size="icon"><ActionIcon icon={Pencil} label="Edit" /></Button>
      <Button variant="outline" size="icon"><ActionIcon icon={Archive} label="Archive" /></Button>
    </div>
  )
}

/** A trainer's answer to a change of the quiz: the main one in yellow. */
export const ToReview: Story = {
  render: () => (
    <div className="flex w-full items-center gap-2">
      <span className="grow">Sam asks to archive a question</span>
      <Button size="icon"><ActionIcon icon={Check} label="Approve" /></Button>
      <Button variant="outline" size="icon"><ActionIcon icon={X} label="Reject" /></Button>
    </div>
  )
}

/** Small, after what it removes. */
export const AfterAName: Story = {
  render: () => (
    <span className="flex items-center gap-2">
      Kim
      <Button variant="danger" size="iconSm" aria-label="Remove Kim"><ActionIcon icon={X} label="Remove" /></Button>
    </span>
  )
}

/** Over a picture. */
export const OnAPicture: Story = {
  render: () => <div className="flex h-32 w-full items-start justify-end rounded-control bg-muted p-2"><Button variant="outline" size="icon"><ActionIcon icon={Maximize} label="Full screen" /></Button></div>
}
