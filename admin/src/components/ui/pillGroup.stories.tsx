import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from './button'
import { PillGroup } from './pillGroup'

const meta: Meta<typeof PillGroup> = { title: 'Design system/PillGroup', component: PillGroup }
export default meta

const ANSWERS = ['I\'m in', 'Maybe', 'Can\'t join']

function Choices() {
  const [answer, setAnswer] = useState(ANSWERS[0])
  return (
    <PillGroup role="group" aria-label="Can you play?" className="w-fit rounded-full bg-muted p-1">
      {ANSWERS.map(text => <Button key={text} size="sm" variant="choice" aria-pressed={answer === text} onClick={() => { setAnswer(text) }}>{text}</Button>)}
    </PillGroup>
  )
}

/** The pill glides under the pressed button. */
export const Default: StoryObj<typeof PillGroup> = { render: () => <Choices /> }
