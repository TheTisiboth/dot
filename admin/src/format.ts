// The team's dates, in the browser's zone (the team's own)
const DATE_TIME = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const formatDateTime = (date: Date): string => DATE_TIME.format(date)
