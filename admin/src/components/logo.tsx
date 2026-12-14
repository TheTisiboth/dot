import { useState } from 'react'
import dackel from '@/assets/dackelWalking.svg'
import dog from '@/assets/dog.png'
import { Bubble } from '@/components/ui/bubble'
import { useJump } from '@/components/ui/useJump'

const BARKS = ['Wuff!', 'Throw it!', 'Again!', 'Once more!', 'Here comes the Dackel!']

/** The dog jumps under the mouse and barks when petted; its last bark brings the club's Dackel, who walks along the tram's roof. */
export function Logo() {
  const [pets, setPets] = useState(0)
  const { jump, land, jumpClass } = useJump()
  const walks = Math.floor(pets / BARKS.length)
  return (
    <div className="relative">
      <button
        type="button"
        aria-label="dot: pet the dog"
        onClick={() => { setPets(pets + 1) }}
        onMouseEnter={jump}
        className="flex cursor-pointer items-center gap-2 rounded-full text-xl font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span onAnimationEnd={land} className={`origin-bottom ${jumpClass}`}>
          <img key={pets} src={dog} alt="" className={`size-10 sm:size-14 ${pets > 0 ? 'motion-safe:animate-flip' : ''}`} />
        </span>
        dot
      </button>
      <span aria-live="polite">
        {pets > 0 && <Bubble key={pets} text={BARKS[(pets - 1) % BARKS.length] ?? ''} className="-top-1 left-full" />}
      </span>
      {walks > 0 && <img key={walks} src={dackel} alt="" className="pointer-events-none fixed bottom-11 left-0 z-20 hidden h-26 max-w-none motion-safe:block motion-safe:animate-walk" />}
    </div>
  )
}
