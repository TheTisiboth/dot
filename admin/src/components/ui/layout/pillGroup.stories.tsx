import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { inRouterAt } from '../../../../.storybook/inRouter'
import { Button, buttonVariants } from '@/components/ui/actions/button'
import { PillGroup } from './pillGroup'

const meta: Meta<typeof PillGroup> = { title: 'Layout/PillGroup', component: PillGroup }
export default meta

const ANSWERS = ['I\'m in', 'Maybe', 'Can\'t join']

function Choices() {
  const [answer, setAnswer] = useState(ANSWERS[0])
  return (
    <PillGroup role="group" aria-label="Can you play?" boxed>
      {ANSWERS.map(text => <Button key={text} size="sm" variant="choice" aria-pressed={answer === text} onClick={() => { setAnswer(text) }}>{text}</Button>)}
    </PillGroup>
  )
}

/** The pill glides under the pressed button. */
export const Default: StoryObj<typeof PillGroup> = { render: () => <Choices /> }

const PAGES = [['/', 'Overview'], ['/calendar', 'Calendar'], ['/tactics', 'Tactics']] as const

/** The menu, on the ground: the tram stops at the open page. */
export const Menu: StoryObj<typeof PillGroup> = {
  decorators: [inRouterAt('/calendar')],
  args: {
    pill: 'tram',
    className: '[--pill:var(--tram)]',
    children: PAGES.map(([to, name]) => <Link key={to} to={to} className={buttonVariants({ variant: 'menu', size: 'sm' })} activeOptions={{ exact: to === '/' }}>{name}</Link>)
  }
}
