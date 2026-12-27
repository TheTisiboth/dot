import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import dog from '@/assets/dog.svg'
import disc from '@/assets/disc.svg'
import kite from '@/assets/kite.svg'
import { Carousel } from './carousel'

const meta: Meta<typeof Carousel> = { title: 'Display/Carousel', component: Carousel }
export default meta

const PICTURES = [dog, disc, kite]

/** The pictures of a tactic, one picked. */
function Pictures({ count }: { count: number }) {
  const [shown, setShown] = useState(0)
  return (
    <div className="max-w-xl">
      <Carousel label="Pictures and videos">
        {Array.from({ length: count }, (_, index) => (
          <li key={index}>
            <button
              type="button"
              aria-label={`Vertical stack, ${index + 1} of ${count}`}
              aria-pressed={index === shown}
              onClick={() => { setShown(index) }}
              className="block h-20 w-full overflow-hidden rounded-control border-2 border-ink bg-field p-2 aria-pressed:ring-3 aria-pressed:ring-tram"
            >
              <img src={PICTURES[index % PICTURES.length]} alt="" className="size-full object-contain" />
            </button>
          </li>
        ))}
      </Carousel>
    </div>
  )
}

export const Default: StoryObj<typeof Pictures> = { render: () => <Pictures count={10} /> }

/** All in sight: no arrows. */
export const Few: StoryObj<typeof Pictures> = { render: () => <Pictures count={3} /> }
