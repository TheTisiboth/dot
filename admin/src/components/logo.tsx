import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import dackel from '@/assets/dackelWalking.svg'
import dog from '@/assets/dog.png'
import { Bubble } from '@/components/ui/bubble'
import { useJump } from '@/components/ui/useJump'

const BARKS = ['Wuff!', 'Throw it!', 'Again!', 'Once more!', 'Here comes the Dackel!']

const FOCUS_RING = 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

/** The dog jumps under the mouse and barks when petted; its last bark brings the club's Dackel, who walks along the tram's roof. The name leads home. */
export function Logo() {
  const [pets, setPets] = useState(0)
  const { jump, land, jumpClass } = useJump()
  const walks = Math.floor(pets / BARKS.length)
  return (
    <div className="relative flex items-center gap-2 text-xl font-bold">
      <button
        type="button"
        aria-label="Pet the dog"
        onClick={() => { setPets(pets + 1) }}
        onMouseEnter={jump}
        className={`cursor-pointer rounded-full ${FOCUS_RING}`}
      >
        <span onAnimationEnd={land} className={`block origin-bottom ${jumpClass}`}>
          <img key={pets} src={dog} alt="" className={`size-10 sm:size-14 ${pets > 0 ? 'motion-safe:animate-flip' : ''}`} />
        </span>
      </button>
      <Link to="/" className={`rounded-full ${FOCUS_RING}`}>dot</Link>
      <span aria-live="polite">
        {pets > 0 && <Bubble key={pets} text={BARKS[(pets - 1) % BARKS.length] ?? ''} className="-top-1 left-full" />}
      </span>
      {walks > 0 && <img key={walks} src={dackel} alt="" className="pointer-events-none fixed bottom-11 left-0 z-20 hidden h-26 max-w-none motion-safe:block motion-safe:animate-walk" />}
    </div>
  )
}
