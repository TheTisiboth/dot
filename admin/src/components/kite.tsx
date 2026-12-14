import { type PointerEvent, useRef } from 'react'
import kite from '@/assets/kite.svg'

interface Point { x: number; y: number }
/** Where the kite is, from its home (px), how fast it flies and how hard the wind blows (px/s). */
export interface Flight { at: Point; speed: Point; wind: Point }
/** From the middle of the sail to where the wind drops on each side, in px. */
export interface Room { left: number; right: number; up: number; down: number }

const WIND_PX_PER_S = 110
const WIND_FADES_S = 1
/** The kite has some weight: it never starts, turns or stops at once. */
const FOLLOWS_WIND_S = 0.3
/** The cursor keeps enough space to get behind the kite and blow it back. */
const SIDE_PX = 56
/** The wind drops over the last bit before a side. */
const LULL_PX = 40
/** The tram, and the string of the kite. */
const GROUND_PX = 90
const LONGEST_FRAME_S = 0.05

const between = (min: number, value: number, max: number) => Math.max(min, Math.min(value, max))

export const CALM: Flight = { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 }, wind: { x: 0, y: 0 } }

/** The cursor is where the wind comes from, whichever way it moves: the kite is never dragged along. */
export const windFrom = (cursor: Point, sail: Point): Point => {
  const [x, y] = [sail.x - cursor.x, sail.y - cursor.y]
  const distance = Math.hypot(x, y) || 1
  return { x: x / distance * WIND_PX_PER_S, y: y / distance * WIND_PX_PER_S }
}

/** The flight some time later: with the wind, which fades, along a side it meets, and back home once it calms down. */
export const fly = ({ at, speed, wind }: Flight, seconds: number, room: Room): Flight => {
  const away = Math.hypot(at.x, at.y)
  // About 10 px/s, faster from far away, slower for a soft landing
  const calm = 1 - Math.min(1, Math.hypot(wind.x, wind.y) / WIND_PX_PER_S)
  const homeward = Math.min(1 / 3, Math.max(10 / away, 1 / 9)) * calm
  const follows = 1 - Math.exp(-seconds / FOLLOWS_WIND_S)
  const fades = Math.exp(-seconds / WIND_FADES_S)
  const open = {
    x: between(0, (wind.x > 0 ? room.right : room.left) / LULL_PX, 1),
    y: between(0, (wind.y > 0 ? room.down : room.up) / LULL_PX, 1),
  }
  const along = (axis: 'x' | 'y', other: 'x' | 'y') => {
    const slip = Math.abs(wind[other]) * (1 - open[other]) * (wind[axis] > 0 ? 1 : -1)
    const wanted = (wind[axis] + slip) * open[axis] - at[axis] * homeward
    const next = speed[axis] + (wanted - speed[axis]) * follows
    return { at: at[axis] + next * seconds, speed: next }
  }
  const x = along('x', 'y')
  const y = along('y', 'x')
  return { at: { x: x.at, y: y.at }, speed: { x: x.speed, y: y.speed }, wind: { x: wind.x * fades, y: wind.y * fades } }
}

const landed = ({ at, wind }: Flight) => Math.hypot(at.x, at.y) < 0.5 && Math.hypot(wind.x, wind.y) < 1

const middleOf = (element: HTMLElement): Point => {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}

/** Sways in the wind. A cursor or finger close to its sail blows it away, then it drifts back home. */
export function Kite() {
  const box = useRef<HTMLDivElement>(null)
  const flight = useRef<Flight>(undefined)
  const cursor = useRef<Point>(undefined)

  const takeOff = (sail: HTMLElement) => {
    let last = performance.now()
    // The kite moves by itself, so the cursor gets on and off it without any event on the sail
    const landing = new AbortController()
    window.addEventListener('pointermove', ({ clientX, clientY }) => { cursor.current = { x: clientX, y: clientY } }, { signal: landing.signal })
    const frame = (now: number) => {
      if (!box.current || !flight.current) { landing.abort(); return }
      const middle = middleOf(sail)
      const close = cursor.current && Math.hypot(middle.x - cursor.current.x, middle.y - cursor.current.y) < sail.offsetWidth / 2
      const wind = close && cursor.current ? windFrom(cursor.current, middle) : flight.current.wind
      const room = { left: middle.x - SIDE_PX, right: window.innerWidth - SIDE_PX - middle.x, up: middle.y - SIDE_PX, down: window.innerHeight - GROUND_PX - middle.y }
      const next = fly({ ...flight.current, wind }, between(0, (now - last) / 1000, LONGEST_FRAME_S), room)
      last = now
      flight.current = landed(next) ? undefined : next
      box.current.style.translate = flight.current ? `${next.at.x}px ${next.at.y}px` : ''
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  const blow = ({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) => {
    cursor.current = { x: clientX, y: clientY }
    const resting = !flight.current
    flight.current = { ...flight.current ?? CALM, wind: windFrom(cursor.current, middleOf(currentTarget)) }
    if (resting) takeOff(currentTarget)
  }

  return (
    <div ref={box} className="absolute right-24 bottom-30 w-12 will-change-[translate] motion-reduce:translate-none! xl:right-3 xl:bottom-64 xl:w-14">
      <div className="origin-bottom-right motion-safe:animate-sway">
        <img src={kite} alt="" />
        {/* Around the sail only, not the string */}
        <div
          data-testid="sail"
          onPointerEnter={blow}
          onPointerMove={blow}
          onPointerLeave={({ pointerType }) => { if (pointerType !== 'mouse') cursor.current = undefined }}
          className="pointer-events-auto absolute top-[36%] left-[24%] size-16 -translate-1/2 rounded-full"
        />
      </div>
    </div>
  )
}
