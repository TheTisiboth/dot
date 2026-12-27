import { twoDigits } from '@/lib/format'

/** A day of next month, YYYY-MM-DD: a date written in a story would one day be past, and no longer be picked. */
export const nextMonth = (day: number): string => {
  const today = new Date()
  const first = new Date(today.getFullYear(), today.getMonth() + 1)
  return `${first.getFullYear()}-${twoDigits(first.getMonth() + 1)}-${twoDigits(day)}`
}
