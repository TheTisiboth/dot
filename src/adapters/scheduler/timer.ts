import { type Timer } from '#training/ports'

export const timer: Timer = (at, run) => {
  const handle = setTimeout(() => { run(new Date()) }, Math.max(0, at.getTime() - Date.now()))
  return () => { clearTimeout(handle) }
}
