import { type AnimationEvent, useState } from 'react'

/** A jump under the mouse that always lands: with `:hover` alone it stops in the air once the mouse leaves. */
export function useJump() {
  const [jumping, setJumping] = useState(false)
  return {
    jump: () => { setJumping(true) },
    // What jumps can hold an animation of its own, whose end is not the landing
    land: ({ target, currentTarget }: AnimationEvent) => { if (target === currentTarget) setJumping(false) },
    jumpClass: jumping ? 'motion-safe:animate-jump' : ''
  }
}
