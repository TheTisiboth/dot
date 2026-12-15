// The team's dates, in the browser's zone (the team's own)
const DATE_TIME = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

// With the year: a chart may span several
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })

export const formatDateTime = (date: Date): string => DATE_TIME.format(date)

export const formatDay = (date: Date): string => DAY.format(date)

export const formatShortDate = (date: Date): string => SHORT_DATE.format(date)

/** `rate` goes from 0 to 1. */
export const formatPercent = (rate: number): string => `${Math.round(100 * rate)}%`

export const formatVotes = ({ voters, correct }: { voters: number; correct: number }): string => `${correct} of ${voters} right (${formatPercent(correct / voters)})`

/** Indexed as `getDay()` counts. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const FLAG_REASON_LABELS = { wrongAnswer: 'Wrong answer', unclear: 'Unclear', typo: 'Typo', other: 'Something else' }

export const TRAINING_STATE_LABELS = { regular: 'As scheduled', extra: 'Extra', moved: 'Time or place changed', cancelled: 'Cancelled' }
