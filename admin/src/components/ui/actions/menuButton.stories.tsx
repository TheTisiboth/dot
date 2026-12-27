import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link } from '@tanstack/react-router'
import { PillGroup } from '@/components/ui/layout/pillGroup'
import { inRouter } from '../../../../.storybook/inRouter'
import { buttonVariants } from './button'
import { MenuButton } from './menuButton'

const meta: Meta<typeof MenuButton> = { title: 'Actions/MenuButton', component: MenuButton, decorators: [inRouter] }
export default meta

const PAGES = [['/', 'Overview'], ['/calendar', 'Calendar'], ['/tactics', 'Tactics']] as const

/** The menu on a phone. Closes on a pick, Escape or a tap beside it. */
export const Default: StoryObj<typeof MenuButton> = {
  render: () => (
    <div className="flex justify-end">
      <MenuButton>
        {close => (
          <PillGroup pill="tram" className="flex-col [--pill:var(--tram)] *:h-11 *:justify-start">
            {PAGES.map(([to, name]) => <Link key={to} to={to} onClick={close} className={buttonVariants({ variant: 'menu' })} activeOptions={{ exact: to === '/' }}>{name}</Link>)}
          </PillGroup>
        )}
      </MenuButton>
    </div>
  )
}
