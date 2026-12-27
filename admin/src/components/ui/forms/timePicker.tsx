import { twoDigits } from '@/lib/format'
import { Select } from './select'

const STEP_MINUTES = 15
const TIMES = Array.from({ length: 24 * 60 / STEP_MINUTES }, (_, step) => `${twoDigits(Math.floor(step * STEP_MINUTES / 60))}:${twoDigits(step * STEP_MINUTES % 60)}`)

/** A time of day, HH:MM, by quarters of an hour; one saved between two stays pickable. */
export function TimePicker({ value, onPick, placeholder = 'Pick a time', invalid }: { value: string; onPick: (time: string) => void; placeholder?: string; invalid?: boolean }) {
  const times = value === '' || TIMES.includes(value) ? TIMES : [...TIMES, value].sort()
  return <Select value={value} options={times.map(time => [time, time])} onPick={onPick} placeholder={placeholder} invalid={invalid} className="sm:w-36" />
}
