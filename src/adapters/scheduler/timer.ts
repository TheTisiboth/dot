import { type Timer } from '#training/ports'

// setTimeout's longest wait, under 25 days: a longer one fires at once
const MAX_DELAY_MS = 2 ** 31 - 1

export const timer: Timer = (at, run) => {
  let handle: NodeJS.Timeout
  const wait = (): void => {
    const delay = Math.max(0, at.getTime() - Date.now())
    handle = delay > MAX_DELAY_MS ? setTimeout(wait, MAX_DELAY_MS) : setTimeout(() => { run(new Date()) }, delay)
  }
  wait()
  return () => { clearTimeout(handle) }
}
