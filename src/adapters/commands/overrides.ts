import { type Training, type TrainingCalendar } from '#training/domain/calendar'
import { type OverrideResult, type TrainingOverrides } from '#training/application/overrides'
import { type TrainingLocation, parseLocation } from '#config/env'
import { locationSchema } from '#config/teamSettings'
import { EMOJIS } from '#shared/emojis'
import { formatClock, formatDay, formatDayTime } from '#shared/formatters'
import { locationLink } from '#shared/html'
import { atTime } from '#shared/time'
import { type Command } from '#adapters/commands/registry'

const MOVE_USAGE = '<YYYY-MM-DD> <HH:MM|-> [location]'
const MOVE_ARGS = /^(\d{4})-(\d{2})-(\d{2})\s+(\S+)(?:\s+(.+))?$/s
const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/

interface OverrideCommandsDeps {
  calendar: TrainingCalendar;
  overrides: TrainingOverrides;
}

/** What /move asks for, parsed at the boundary (DOT-004): the day, a new start that day and/or a place. */
type MoveRequest = { day: Date; time?: { hour: number; minute: number }; location?: TrainingLocation } | { error: string }

export const parseMove = (args: string): MoveRequest => {
  const [, year, month, date, rawTime = '', rawLocation] = MOVE_ARGS.exec(args.trim()) ?? []
  if (!year) return { error: `usage: /move ${MOVE_USAGE}` }

  const day = new Date(Number(year), Number(month) - 1, Number(date))
  if (day.getMonth() !== Number(month) - 1 || day.getDate() !== Number(date)) return { error: `${year}-${month}-${date} is not a date` }

  const [, hour, minute] = CLOCK.exec(rawTime) ?? []
  if (rawTime !== '-' && !hour) return { error: `${rawTime} is not a time: HH:MM, or - to keep it` }

  const location = rawLocation === undefined ? undefined : locationSchema.safeParse(parseLocation(rawLocation.trim()))
  if (location && !location.success) return { error: `location: ${location.error.issues[0]?.message}` }
  if (!hour && !location) return { error: 'nothing to change: give a time, a location or both' }

  return { day, ...(hour && { time: { hour: Number(hour), minute: Number(minute) } }), ...(location && { location: location.data }) }
}

const TEAM_TOLD = {
  told: 'The team was told on the announcement.',
  notAnnounced: 'Not announced yet: the announcement will say so.',
  failed: `${EMOJIS.WARNING} The team could NOT be told: write to them.`
}

const outcome = (result: OverrideResult, done: string): string => {
  if ('refused' in result) return `${EMOJIS.CROSS_MARK} Nothing changed: ${result.refused}.`
  const { training, teamTold } = result
  const told = TEAM_TOLD[teamTold]
  const state = training.cancelled ? 'cancelled' : `${formatDayTime(training.startsAt)} at ${locationLink(training.location)}`
  return `${EMOJIS.CHECK_MARK} ${done}: ${formatDay(training.scheduledAt)}, now ${state}.\n${told}`
}

/** Button data is the training's regular start, in ms: a restart loses nothing. */
const trainingButton = (command: string, label: string, training: Pick<Training, 'scheduledAt'>) =>
  [{ text: label, callback_data: `${command}:${training.scheduledAt.getTime()}` }]

/** Admin commands that change one training. */
export const overrideCommands = ({ calendar, overrides }: OverrideCommandsDeps): Command[] => [
  {
    name: 'cancel',
    description: 'Cancel one of the next trainings',
    adminOnly: true,
    run: async ({ reply }) => {
      const trainings = overrides.upcoming(new Date()).filter(({ cancelled }) => !cancelled)
      await reply.text(`${EMOJIS.CALENDAR} Which training should be cancelled?`, {
        buttons: { inline_keyboard: trainings.map(training => trainingButton('cancel', formatDayTime(training.startsAt), training)) }
      })
    },
    onButton: async ({ data, reply, setButtons, sender }) => {
      await setButtons({ inline_keyboard: [] })
      await reply.text(outcome(await overrides.cancel(new Date(Number(data)), { changedBy: sender }, new Date()), 'Cancelled'))
    }
  },
  {
    name: 'move',
    description: 'Move one training to a new time or place, the same day',
    usage: MOVE_USAGE,
    adminOnly: true,
    run: async ({ args, reply, sender }) => {
      const request = parseMove(args)
      if ('error' in request) {
        await reply.plain(`${EMOJIS.CROSS_MARK} Nothing changed: ${request.error}`)
        return
      }
      const training = calendar.trainingOn(request.day)
      if (!training) {
        await reply.plain(`${EMOJIS.CROSS_MARK} Nothing changed: no training on ${formatDay(request.day)}.`)
        return
      }
      const startsAt = request.time && atTime(training.scheduledAt, request.time)
      await reply.text(outcome(await overrides.move(training.scheduledAt, { startsAt, location: request.location }, sender, new Date()), 'Moved'))
    }
  },
  {
    name: 'overrides',
    description: 'List the changed trainings, with Undo',
    adminOnly: true,
    run: async ({ reply }) => {
      const active = overrides.active(new Date())
      if (active.length === 0) {
        await reply.plain('No training is changed: all run as scheduled.')
        return
      }
      const label = ({ trainingAt, cancelled, startsAt, location }: (typeof active)[number]) =>
        `Undo ${formatDay(trainingAt)}: ${cancelled ? 'cancelled' : [startsAt && formatClock(startsAt), location?.name].filter(Boolean).join(', ')}`
      await reply.text(`${EMOJIS.MEMO} Changed trainings: tap one to run it as scheduled again.`, {
        buttons: { inline_keyboard: active.map(override => trainingButton('overrides', label(override), { scheduledAt: override.trainingAt })) }
      })
    },
    onButton: async ({ data, reply, setButtons }) => {
      await setButtons({ inline_keyboard: [] })
      await reply.text(outcome(await overrides.undo(new Date(Number(data)), new Date()), 'Back to the schedule'))
    }
  }
]
