import { armAt } from '../../shared/time'
import { type Timer } from '../../training/ports'

export const timer: Timer = (at, run) => {
  const handle = armAt(at, () => { run(new Date()) })
  return () => { clearTimeout(handle) }
}
