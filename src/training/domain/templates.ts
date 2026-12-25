import { type Training } from '#training/domain/calendar'
import { EMOJIS } from '#shared/emojis'
import { MARKERS } from '#training/domain/markers'
import { capitalize, formatClock, formatIsoDay, ofDay, onDay } from '#shared/formatters'
import { escapeHtml, locationLink } from '#shared/html'
import { HOUR_MS } from '#shared/time'
import { type Attendance } from '#training/domain/attendance'

const startTimeText = ({ startsAt, throwingAt }: Training): string =>
  throwingAt
    ? `throwing at ${formatClock(throwingAt)}, starting at ${formatClock(startsAt)}`
    : `starting at ${formatClock(startsAt)}`

/** What the posts call it, as HTML: its title, else a training. */
const nameOf = ({ title }: Training): string => title === undefined ? 'training' : escapeHtml(title)

export const announcement = (training: Training, now: Date): string => `${EMOJIS.FRISBEE} ${capitalize(nameOf(training))} ${onDay(training.startsAt, now)} at ${locationLink(training.location)}, ${startTimeText(training)}.

React ${EMOJIS.THUMBS_UP} if you're coming, ${EMOJIS.THUMBS_DOWN} if you're not.

The more the merrier! ${EMOJIS.ROCKET}`

export const trainerRequest = (training: Training, now: Date): string => `${EMOJIS.COACH} Who can coach ${ofDay('training', training.startsAt, now)}, starting at ${formatClock(training.startsAt)}?

React ${EMOJIS.THUMBS_UP} if you can lead it.

Thanks! ${EMOJIS.FRISBEE}`

/** Deliberately template-only: a key holder reacting with the wrong emoji is worse than a boring message. */
export const keyRequest = ({ startsAt }: Training, now: Date): string =>
  `${MARKERS.KEY} Key holders: react ${EMOJIS.THUMBS_UP} if you're bringing the hall key ${onDay(startsAt, now)}, ${EMOJIS.CRYING} if you have it but can't come.`

export const attendanceReminder = (training: Training, { count, threshold }: Attendance): string =>
  `${MARKERS.ATTENDANCE_REMINDER} ${count} of the ${threshold} players we need are in for the ${formatClock(training.startsAt)} ${nameOf(training)}.

Coming? React ${EMOJIS.THUMBS_UP} on the announcement above.

${EMOJIS.WARNING} Below ${threshold}, we may have to cancel.`

/** Template-only, a reply on the announcement: the training as an admin changed it after it went out. */
export const changeNotice = (training: Training): string => {
  if (training.cancelled) return `${MARKERS.CANCELLATION} <b>Update: ${nameOf(training)} cancelled.</b> Sorry, ${training.title === undefined ? 'no training' : 'it is off'} this time.${training.cancelReason ? `\nReason: ${escapeHtml(training.cancelReason)}` : ''}`
  if (training.title === undefined) return `${EMOJIS.LOCATION} <b>Update: training</b> at ${locationLink(training.location)}, ${startTimeText(training)}.`
  return `${EMOJIS.LOCATION} <b>Update: no training this time, ${nameOf(training)} instead</b>, at ${locationLink(training.location)}, ${startTimeText(training)}.

Your ${EMOJIS.THUMBS_UP} above still counts.`
}

/** Deliberately template-only: a cancellation must never be garbled by the LLM. */
export const cancellationNotice = (training: Training, { count, threshold }: Attendance, cancelHoursBefore: number): string =>
  `${MARKERS.CANCELLATION} <b>${capitalize(nameOf(training))} should be cancelled: not enough players.</b>

${EMOJIS.RUNNER} ${formatClock(training.startsAt)} at ${escapeHtml(training.location.name)}
${EMOJIS.THUMBS_UP} <b>${count}</b> of the <b>${threshold}</b> needed, ${cancelHoursBefore}h before the start`

/** How long a training lasts in the shared calendar: the team only sets its start. */
export const TRAINING_MS = 2 * HOUR_MS

/** The training in the shared calendar, as plain text. Public: no count, no name, but its title and why it is cancelled (DOT-014). */
export const trainingEvent = ({ scheduledAt, startsAt, throwingAt, location: { name, url }, cancelled, cancelReason, title = 'Training' }: Training) => ({
  // Its day, not its time: no season has two a day, and a new practice time must not make a second event
  id: `training-${formatIsoDay(scheduledAt)}`,
  category: 'Training' as const,
  title: cancelled ? `${title} cancelled` : title,
  when: { start: startsAt, end: new Date(startsAt.getTime() + TRAINING_MS) },
  location: name,
  description: cancelled ? cancelReason ?? '' : [...throwingAt ? [`Throwing at ${formatClock(throwingAt)}`] : [], ...url ? [`Map: ${url}`] : []].join('\n'),
  cancelled
})
