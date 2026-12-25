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

export const formatVotes = ({ voters, correct }: { voters: number; correct: number }): string => `${correct} of ${voters} right (${formatPercent(correct / voters)})`

/** Indexed as `getDay()` counts. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const QUIZ_LEVEL_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

export const QUIZ_MODE_LABELS = { indoor: 'Indoor', outdoor: 'Outdoor' }

export const FLAG_REASON_LABELS = { wrongAnswer: 'Wrong answer', unclear: 'Unclear', typo: 'Typo', other: 'Something else' }

export const TRAINING_STATE_LABELS = { regular: 'As scheduled', extra: 'Extra', moved: 'Changed', cancelled: 'Cancelled' }

/** A whole day, YYYY-MM-DD, as the date it starts on here. */
export const dayStart = (day: string) => new Date(`${day}T00:00`)

/** "7 Mar 2027" */
export const formatWholeDay = (date: Date): string => WHOLE_DATE.format(date)

/** "7–8 Mar 2027", or one day alone. */
export const formatDays = (start: string, end: string): string => WHOLE_DATE.formatRange(dayStart(start), dayStart(end))

const DAY_MS = 24 * 60 * 60_000

/** Negative once it is past; rounded, as a clock change makes one day 23 or 25 hours long. */
export const daysUntil = (day: string): number => Math.round((dayStart(day).getTime() - new Date().setHours(0, 0, 0, 0)) / DAY_MS)

/** "80€", "12.50€" */
export const formatFee = (euros: number): string => `${Number.isInteger(euros) ? euros : euros.toFixed(2)}€`

export const DIVISION_LABELS = { softMixed: 'Soft mixed', realMixed: 'Real mixed', open: 'Open', women: 'Women' }

export const FORMAT_LABELS = { fours: '4v4', fives: '5v5', sixes: '6v6', sevens: '7v7' }

export const SURFACE_LABELS = { grass: 'Grass', sand: 'Sand', indoorHall: 'Indoor hall', indoorSand: 'Indoor sand', astroTurfLong: 'Astro turf, long', astroTurfShort: 'Astro turf, short' }

export const LEVEL_LABELS = { low: 'Low level', medium: 'Medium level', high: 'High level', all: 'All levels' }

export const APPLICATION_LABELS = {
  notApplied: 'Not applied yet',
  applied: 'Applied, waiting for an answer',
  waitingList: 'Waiting list',
  acceptedNotReplied: 'Accepted, we must reply',
  acceptedNotConfirmed: 'We replied, waiting for confirmation',
  confirmed: 'Confirmed, we\'re going',
  notAccepted: 'Not accepted',
  cancelled: 'Cancelled'
}

export const AVAILABILITY_LABELS = { in: 'I\'m in', maybe: 'Maybe', out: 'Can\'t join' }

export const SIDE_LABELS = { offence: 'Offence', defence: 'Defence' }

export const TACTIC_MODE_LABELS = { indoor: 'Indoor 5v5', outdoor: 'Outdoor 7v7' }

export const MATCHING_LABELS = { fmp: 'FMP', mmp: 'MMP', unset: 'FMP or MMP not set' }
