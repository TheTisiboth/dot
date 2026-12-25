import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button, buttonVariants } from './button'
import { PillGroup } from './pillGroup'

const meta: Meta<typeof PillGroup> = { title: 'Design system/PillGroup', component: PillGroup }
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

/** The menu, on the ground: the tram stops at the open page. */
export const Menu: StoryObj<typeof PillGroup> = {
  args: {
    pill: 'tram',
    children: ['Overview', 'Calendar', 'Tactics'].map(name => <a key={name} href={`#${name}`} aria-current={name === 'Calendar' ? 'page' : undefined} className={buttonVariants({ variant: 'menu', size: 'sm' })}>{name}</a>)
  }
}
