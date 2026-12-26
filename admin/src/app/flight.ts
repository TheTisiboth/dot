export interface Point { x: number; y: number }
/** Where the kite is, from its home (px), how fast it flies and how hard the wind blows (px/s). */
export interface Flight { at: Point; speed: Point; wind: Point }
/** From the middle of the sail to where the wind drops on each side, in px. */
export interface Room { left: number; right: number; up: number; down: number }

const WIND_PX_PER_S = 110
const WIND_FADES_S = 1
/** The kite has some weight: it never starts, turns or stops at once. */
const FOLLOWS_WIND_S = 0.3
/** The wind drops over the last bit before a side. */
const LULL_PX = 40

export const between = (min: number, value: number, max: number) => Math.max(min, Math.min(value, max))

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

/** Home again, in no wind. */
export const landed = ({ at, wind }: Flight) => Math.hypot(at.x, at.y) < 0.5 && Math.hypot(wind.x, wind.y) < 1
