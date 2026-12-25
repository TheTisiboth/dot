import { type Meta, type StoryObj } from '@storybook/react-vite'
import { ActionIcon } from './actionIcon'
import { Button } from './button'

const ACTIONS = ['announce', 'cancel', 'move', 'undo', 'edit', 'archive', 'unarchive', 'approve', 'reject', 'fullScreen', 'moveUp', 'remove'] as const

const meta: Meta<typeof ActionIcon> = { title: 'Design system/ActionIcon', component: ActionIcon }
export default meta

/** In an icon button, the label shows on hover or focus. */
export const All: StoryObj<typeof ActionIcon> = {
  render: () => (
    <div className="flex gap-2 pt-8">
      {ACTIONS.map(action => <Button key={action} variant="ghost" size="icon"><ActionIcon action={action} /></Button>)}
    </div>
  )
}
