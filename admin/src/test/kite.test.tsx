import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { CALM, fly, type Flight, type Room, windFrom } from '@/app/flight'
import { ADMIN } from './fixtures'
import { clientWith, renderAt } from './render'

const FRAME_S = 1 / 60
const OPEN_SKY: Room = { left: 1000, right: 1000, up: 1000, down: 1000 }

const flown = (flight: Flight, seconds: number, room = OPEN_SKY) => {
  const path = [flight]
  for (let time = 0; time < seconds; time += FRAME_S) path.push(fly(path.at(-1) ?? flight, FRAME_S, room))
  return path
}
const end = (path: Flight[]) => path.at(-1) ?? expect.fail('no flight')

test('the wind blows away from the cursor, on every side of the kite', () => {
  const sail = { x: 100, y: 100 }

  expect(windFrom({ x: 80, y: 100 }, sail).x).toBeGreaterThan(0)
  expect(windFrom({ x: 120, y: 100 }, sail).x).toBeLessThan(0)
  expect(windFrom({ x: 100, y: 80 }, sail).y).toBeGreaterThan(0)
  expect(windFrom({ x: 100, y: 120 }, sail).y).toBeLessThan(0)
  expect(windFrom(sail, sail)).toEqual({ x: 0, y: 0 })
})

test('the kite goes where the wind blows, then drifts back home', () => {
  for (const [x, y] of [[100, 0], [-100, 0], [0, 100], [0, -100]] as const) {
    const pushed = end(flown({ ...CALM, wind: { x, y } }, 2))
    expect(Math.sign(pushed.at.x)).toBe(Math.sign(x))
    expect(Math.sign(pushed.at.y)).toBe(Math.sign(y))

    const back = end(flown(pushed, 30))
    expect(Math.hypot(back.at.x, back.at.y)).toBeLessThan(0.5)
  }
})

test('a push the other way turns the kite around, without a jerk', () => {
  const there = flown({ ...CALM, wind: { x: 100, y: 0 } }, 1)
  const back = flown({ ...end(there), wind: { x: -100, y: 0 } }, 1)

  expect(end(there).speed.x).toBeGreaterThan(0)
  expect(end(back).speed.x).toBeLessThan(0)
  const speeds = [...there, ...back].map(({ speed }) => speed.x)
  expect(Math.max(...speeds.slice(1).map((speed, index) => Math.abs(speed - (speeds[index] ?? speed))))).toBeLessThan(15)
})

test('at a side of the window the kite does not leave, but slips along it', () => {
  let flight = CALM
  for (let push = 0; push < 200; push++) {
    flight = fly({ ...flight, wind: { x: 100, y: 10 } }, FRAME_S, { ...OPEN_SKY, right: 50 - flight.at.x })
  }

  expect(flight.at.x).toBeGreaterThan(0)
  // Its weight carries it a little past where the wind drops, well before the window ends
  expect(flight.at.x).toBeLessThan(65)
  expect(flight.at.y).toBeGreaterThan(50)
})

test('a cursor on the sail blows the kite away', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  await screen.findByText('Alex')
  const sail = screen.getByTestId('sail')
  const kite = container.querySelector<HTMLElement>('div:has(> div > [data-testid=sail])') ?? expect.fail('no kite')

  await userEvent.pointer({ target: sail, coords: { clientX: -5, clientY: -5 } })

  await waitFor(() => { expect(parseFloat(kite.style.translate)).toBeGreaterThan(0) })
})
