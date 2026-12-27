import { type PointerEvent, useRef } from 'react'
import kite from '@/assets/kite.svg'
import { CALM, type Flight, type Point, type Room, between, fly, landed, windFrom } from './flight'

/** The cursor keeps enough space to get behind the kite and blow it back. */
const SIDE_PX = 56
/** The tram, and the string of the kite. */
const GROUND_PX = 90
const LONGEST_FRAME_S = 0.05

const middleOf = (element: HTMLElement): Point => {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}

/** The sky around the `middle` of the sail. */
const roomAround = ({ x, y }: Point): Room => ({ left: x - SIDE_PX, right: window.innerWidth - SIDE_PX - x, up: y - SIDE_PX, down: window.innerHeight - GROUND_PX - y })

/** Sways in the wind. A cursor or finger close to its sail blows it away, then it drifts back home. */
export function Kite() {
  const boxRef = useRef<HTMLDivElement>(null)
  const flightRef = useRef<Flight>(undefined)
  const cursorRef = useRef<Point>(undefined)

  const takeOff = (sail: HTMLElement) => {
    let last = performance.now()
    // The kite moves by itself, so the cursor gets on and off it without any event on the sail
    const landing = new AbortController()
    window.addEventListener('pointermove', ({ clientX, clientY }) => { cursorRef.current = { x: clientX, y: clientY } }, { signal: landing.signal })
    const frame = (now: number) => {
      if (!boxRef.current || !flightRef.current) { landing.abort(); return }
      const middle = middleOf(sail)
      const close = cursorRef.current && Math.hypot(middle.x - cursorRef.current.x, middle.y - cursorRef.current.y) < sail.offsetWidth / 2
      const wind = close && cursorRef.current ? windFrom(cursorRef.current, middle) : flightRef.current.wind
      const next = fly({ ...flightRef.current, wind }, between(0, (now - last) / 1000, LONGEST_FRAME_S), roomAround(middle))
      last = now
      flightRef.current = landed(next) ? undefined : next
      boxRef.current.style.translate = flightRef.current ? `${next.at.x}px ${next.at.y}px` : ''
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  const blow = ({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) => {
    cursorRef.current = { x: clientX, y: clientY }
    const resting = !flightRef.current
    flightRef.current = { ...flightRef.current ?? CALM, wind: windFrom(cursorRef.current, middleOf(currentTarget)) }
    if (resting) takeOff(currentTarget)
  }

  return (
    <div ref={boxRef} className="absolute right-24 bottom-30 w-12 will-change-[translate] motion-reduce:translate-none! xl:right-64 xl:w-14">
      <div className="origin-bottom-right motion-safe:animate-sway">
        <img src={kite} alt="" />
        {/* Around the sail only, not the string */}
        <div
          data-testid="sail"
          onPointerEnter={blow}
          onPointerMove={blow}
          onPointerLeave={({ pointerType }) => { if (pointerType !== 'mouse') cursorRef.current = undefined }}
          className="pointer-events-auto absolute top-[36%] left-[24%] size-16 -translate-1/2 rounded-full"
        />
      </div>
    </div>
  )
}
