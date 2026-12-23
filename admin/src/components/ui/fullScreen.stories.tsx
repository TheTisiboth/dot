import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from './button'
import { FullScreen } from './fullScreen'

const meta: Meta<typeof FullScreen> = { title: 'Design system/Full screen', component: FullScreen }
export default meta

function Numbers({ count }: { count: number }) {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  return (
    <>
      <Button onClick={() => { setOpen(true) }}>Open</Button>
      {open && (
        <FullScreen label="Numbers" index={index} count={count} caption={`Number ${index + 1}`} onTurn={setIndex} onClose={() => { setOpen(false) }}>
          <div className="grid size-full place-items-center rounded-md bg-card text-6xl text-foreground">{index + 1}</div>
        </FullScreen>
      )}
    </>
  )
}

export const Several: StoryObj<typeof Numbers> = { render: () => <Numbers count={3} /> }

/** Nothing to turn to: no arrows. */
export const Alone: StoryObj<typeof Numbers> = { render: () => <Numbers count={1} /> }
