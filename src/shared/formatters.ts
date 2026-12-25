import { DAY_MS, type DateConfig, type TimeOfDay } from '#shared/time'

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function formatDate(date: Date): string {
  return `${MONTH_NAMES_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
}

export function formatDateShort(dateConfig: DateConfig): string {
  return `${MONTH_NAMES_SHORT[dateConfig.month - 1]} ${dateConfig.day}`
}

export function getDayName(dayIndex: number): string {
  return DAY_NAMES[dayIndex]
}

/** Weekday and date: "Wednesday, Jun 9, 2027" */
export const formatDay = (date: Date): string => `${getDayName(date.getDay())}, ${formatDate(date)}`

const twoDigits = (value: number) => String(value).padStart(2, '0')

/** YYYY-MM-DD */
export const formatIsoDay = (date: Date): string => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`

/** HH:MM */
export const formatTime = ({ hour, minute }: TimeOfDay): string => `${twoDigits(hour)}:${twoDigits(minute)}`

/** HH:MM of a date */
export const formatClock = (date: Date): string => formatTime({ hour: date.getHours(), minute: date.getMinutes() })

/** Weekday, date and time: "Wednesday, Jun 9, 2027 at 19:30" */
export const formatDayTime = (date: Date): string => `${formatDay(date)} at ${formatClock(date)}`

export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

/** DD/MM/YYYY */
export function formatDateLocale(date: Date): string {
  return date.toLocaleDateString('fr-FR')
}

/** DD/MM/YYYY HH:MM */
export function formatDateTimeLocale(date: Date): string {
  return date.toLocaleString('fr-FR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const startOfDay = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

/** Rounded: a DST change makes one day 23 or 25 hours long. */
export const daysUntil = (date: Date, now: Date): number => Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS)

const nearDay = (date: Date, now: Date): string | undefined => {
  const days = daysUntil(date, now)
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : undefined
}

/** The day of `date` as people say it on `now`: "today", "tomorrow", "on Wednesday, Jun 9". */
export const onDay = (date: Date, now: Date): string =>
  nearDay(date, now) ?? `on ${getDayName(date.getDay())}, ${formatDateShort({ month: date.getMonth() + 1, day: date.getDate() })}`

/** `what` happens on `date`: "tomorrow's training", "the training on Wednesday, Jun 9". */
export const ofDay = (what: string, date: Date, now: Date): string => {
  const near = nearDay(date, now)
  return near ? `${near}'s ${what}` : `the ${what} ${onDay(date, now)}`
}

/** How long until `at`, as people say it: "in 45 min", "in 3h 20min", "tomorrow", "in 2 days". */
export const countdown = (at: Date, now: Date): string => {
  const minutes = Math.ceil((at.getTime() - now.getTime()) / 60_000)
  if (minutes <= 0) return 'started'
  if (minutes < 60) return `in ${minutes} min`
  if (minutes < 24 * 60) return `in ${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}min` : ''}`
  const days = daysUntil(at, now)
  return days === 1 ? 'tomorrow' : `in ${days} days`
}
