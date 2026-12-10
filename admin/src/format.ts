// The team's dates, in the browser's zone (the team's own)
const DATE_TIME = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const formatDateTime = (date: Date): string => DATE_TIME.format(date)

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
// 4 January 1970 was a Sunday: day 0 as getDay() counts
const SUNDAY_MS = 3 * 24 * 60 * 60 * 1000

export const formatDay = (date: Date): string => DAY.format(date)

export const weekdayName = (weekday: number): string => WEEKDAY.format(new Date(SUNDAY_MS + weekday * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000))
