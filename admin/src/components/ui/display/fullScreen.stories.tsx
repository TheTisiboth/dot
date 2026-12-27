import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import dog from '@/assets/dog.svg'
import disc from '@/assets/disc.svg'
import kite from '@/assets/kite.svg'
import { Button } from '@/components/ui/actions/button'
import { FullScreen } from './fullScreen'

const meta: Meta<typeof FullScreen> = { title: 'Display/FullScreen', component: FullScreen }
export default meta

const PICTURES = [{ file: dog, caption: 'The handler looks for the first cut' }, { file: disc, caption: 'The disc goes to the open side' }, { file: kite, caption: 'The deep cut, last' }]

/** The pictures of a tactic. */
function Pictures({ count }: { count: number }) {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const { file, caption } = PICTURES[index]
  return (
    <>
      <Button onClick={() => { setOpen(true) }}>Open</Button>
      {open && (
        <FullScreen label="Vertical stack" index={index} count={count} caption={caption} onTurn={setIndex} onClose={() => { setOpen(false) }}>
          <img src={file} alt={caption} className="size-full rounded-shape bg-field object-contain p-6" />
        </FullScreen>
      )}
    </>
  )
}

export const Several: StoryObj<typeof Pictures> = { render: () => <Pictures count={PICTURES.length} /> }

/** Nothing to turn to: no arrows. */
export const Alone: StoryObj<typeof Pictures> = { render: () => <Pictures count={1} /> }
