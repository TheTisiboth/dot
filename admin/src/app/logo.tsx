import { Link } from '@tanstack/react-router'
import { type AnimationEvent, useState } from 'react'
import dackel from '@/assets/dackelWalking.svg'
import dog from '@/assets/dog.svg'
import { Bubble } from './bubble'

const BARKS = ['Wuff!', 'Throw it!', 'Again!', 'Once more!', 'Here comes the Dackel!']

/** A jump under the mouse that always lands: with `:hover` alone it stops in the air once the mouse leaves. */
function useJump() {
  const [jumping, setJumping] = useState(false)
  return {
    jump: () => { setJumping(true) },
    // What jumps can hold an animation of its own, whose end is not the landing
    land: ({ target, currentTarget }: AnimationEvent) => { if (target === currentTarget) setJumping(false) },
    jumpClass: jumping ? 'motion-safe:animate-jump' : ''
  }
}

/** The dog jumps under the mouse and barks when petted; its last bark brings the club's Dackel, who walks along the tram's roof. The name leads home. */
export function Logo() {
  const [pets, setPets] = useState(0)
  const { jump, land, jumpClass } = useJump()
  const walks = Math.floor(pets / BARKS.length)
  return (
    <div className="relative flex items-center gap-2 font-ink text-3xl">
      <button
        type="button"
        aria-label="Pet the dog"
        onClick={() => { setPets(pets + 1) }}
        onMouseEnter={jump}
        className="cursor-pointer rounded-control"
      >
        <span onAnimationEnd={land} className={`block origin-bottom ${jumpClass}`}>
          <img key={pets} src={dog} alt="" className={`size-10 sm:size-14 ${pets > 0 ? 'motion-safe:animate-flip' : ''}`} />
        </span>
      </button>
      <Link to="/" className="rounded-control px-1 leading-none">dot</Link>
      <span aria-live="polite">
        {pets > 0 && <Bubble key={pets} text={BARKS[(pets - 1) % BARKS.length] ?? ''} className="-top-1 left-full" />}
      </span>
      {walks > 0 && <img key={walks} src={dackel} alt="" className="pointer-events-none fixed bottom-11 left-0 z-20 hidden h-26 max-w-none motion-safe:block motion-safe:animate-walk" />}
    </div>
  )
}
