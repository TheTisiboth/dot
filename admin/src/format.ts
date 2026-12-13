// The team's dates, in the browser's zone (the team's own)
const DATE_TIME = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export const formatDateTime = (date: Date): string => DATE_TIME.format(date)

export const formatDay = (date: Date): string => DAY.format(date)

/** Indexed as `getDay()` counts. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const FLAG_REASON_LABELS = { wrongAnswer: 'Wrong answer', unclear: 'Unclear', typo: 'Typo', other: 'Something else' }

export const TRAINING_STATE_LABELS = { regular: 'As scheduled', moved: 'Time or place changed', cancelled: 'Cancelled' }
