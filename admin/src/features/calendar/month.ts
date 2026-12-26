import { WEEKDAYS, dayStart, twoDigits } from '@/lib/format'

/** YYYY-MM, as the search params and the API name a month. */
export const monthOf = (date: Date) => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}`

/** Day `day` of the month `by` months after `month`; day 0 is the last of the month before, as `Date` counts. */
export const dayOfMonth = (month: string, by: number, day: number) => {
  const first = dayStart(`${month}-01`)
  return new Date(first.getFullYear(), first.getMonth() + by, day)
}

export const daysOf = (month: string) => Array.from({ length: dayOfMonth(month, 1, 0).getDate() }, (_, index) => dayOfMonth(month, 0, index + 1))

/** The team's week starts on Monday. */
export const WEEK = [...WEEKDAYS.slice(1), WEEKDAYS[0]]
