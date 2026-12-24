import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import { MenuButton } from './menuButton'

const meta: Meta<typeof MenuButton> = { title: 'Design system/MenuButton', component: MenuButton }
export default meta

/** Closes on a pick, Escape or a tap beside it. */
export const Default: StoryObj<typeof MenuButton> = {
  render: () => (
    <div className="flex justify-end bg-primary p-3 text-primary-foreground">
      <MenuButton>
        {close => ['Overview', 'Calendar', 'Tactics'].map(page => <Button key={page} variant="menu" onClick={close}>{page}</Button>)}
      </MenuButton>
    </div>
  )
}
