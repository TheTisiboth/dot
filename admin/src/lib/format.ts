// The team's dates, in the browser's zone (the team's own)
const DATE_TIME = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

// With the year: a chart may span several
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })

const WHOLE_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** 7 as 07, as months, days, hours and minutes are written in a date or a time. */
export const twoDigits = (value: number): string => String(value).padStart(2, '0')

export const formatDateTime = (date: Date): string => DATE_TIME.format(date)

export const formatDay = (date: Date): string => DAY.format(date)

export const formatShortDate = (date: Date): string => SHORT_DATE.format(date)

export const formatTime = (date: Date): string => TIME.format(date)

/** "June 2027" */
export const formatMonth = (date: Date): string => MONTH.format(date)

/** `rate` goes from 0 to 1. */
export const formatPercent = (rate: number): string => `${Math.round(100 * rate)}%`

/** Indexed as `getDay()` counts. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** A whole day, YYYY-MM-DD, as the date it starts on here. */
export const dayStart = (day: string) => new Date(`${day}T00:00`)

/** "7 Mar 2027" */
export const formatWholeDay = (date: Date): string => WHOLE_DATE.format(date)

/** "7–8 Mar 2027", or one day alone. */
export const formatDays = (start: string, end: string): string => WHOLE_DATE.formatRange(dayStart(start), dayStart(end))

const DAY_MS = 24 * 60 * 60_000

/** Negative once it is past; rounded, as a clock change makes one day 23 or 25 hours long. */
export const daysUntil = (day: string): number => Math.round((dayStart(day).getTime() - new Date().setHours(0, 0, 0, 0)) / DAY_MS)

/** "1 quiz", "3 quizzes", "No quizzes" */
export const counted = (count: number | 'No', one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`
