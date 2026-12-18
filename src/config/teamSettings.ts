import { z } from 'zod'

// zod only, no I/O: the admin panel validates its forms with these schemas too (DOT-014)

const anyNumber = z.number('must be a number')
const wholeNumber = anyNumber.int('must be a whole number')

const timeOfDay = z.object({ hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) })

// Checked against a non-leap year: a season start has to exist every year
export const monthDaySchema = z.object({ month: z.number().int(), day: z.number().int() })
  .refine(({ month, day }) => month >= 1 && month <= 12 && new Date(2025, month - 1, day).getMonth() === month - 1, 'must be a date that exists every year, so not 29 February')

export const practicesSchema = z.array(z.object({ day: z.number().int().min(0).max(6), time: timeOfDay }))
  .min(1, 'needs at least one weekly training')
  .refine(practices => new Set(practices.map(({ day }) => day)).size === practices.length, 'allows one training per weekday')

export const locationSchema = z.object({
  name: z.string().trim().min(1, 'must not be blank'),
  url: z.string().refine(url => URL.canParse(url), 'the map link must be a full address, like https://…').optional()
})

const seasonSchema = z.object({
  startDate: monthDaySchema,
  location: locationSchema,
  practices: practicesSchema,
  minAttendance: wholeNumber.min(1, 'must be at least 1'),
  keyRequestEnabled: z.boolean(),
  throwingMinutesBefore: wholeNumber.min(0, 'must be 0 or more')
})

type Attendance = { reminderHoursBefore: number; cancelHoursBefore: number }
type MonthDay = z.output<typeof monthDaySchema>

/** The cancellation notice comes after the reminder. */
export const CANCEL_AFTER_REMINDER = {
  holds: ({ reminderHoursBefore, cancelHoursBefore }: Attendance) => cancelHoursBefore < reminderHoursBefore,
  message: 'must be fewer hours than the reminder: the trainers are alerted after the team is reminded'
}

/** Two seasons starting the same day would leave one of them empty. */
export const DISTINCT_SEASON_STARTS = {
  holds: (winter: MonthDay, summer: MonthDay) => winter.month !== summer.month || winter.day !== summer.day,
  message: 'must differ from the winter start date'
}

/** What trainers tune: seasons, attendance timings. */
export const trainingSettingsSchema = z.object({
  attendance: z.object({ reminderHoursBefore: anyNumber.positive('must be more than 0'), cancelHoursBefore: anyNumber.positive('must be more than 0') }),
  seasons: z.object({ winter: seasonSchema, summer: seasonSchema })
})
  .refine(({ attendance }) => CANCEL_AFTER_REMINDER.holds(attendance), { path: ['attendance', 'cancelHoursBefore'], message: CANCEL_AFTER_REMINDER.message })
  .refine(({ seasons }) => DISTINCT_SEASON_STARTS.holds(seasons.winter.startDate, seasons.summer.startDate), { path: ['seasons', 'summer', 'startDate'], message: DISTINCT_SEASON_STARTS.message })

/** What only admins tune: feature toggles, quiz timing, how long training rows are kept, the shared calendar's public link. */
export const botSettingsSchema = z.object({
  enableTrainerMessages: z.boolean(),
  llmEnabled: z.boolean(),
  rulesQuiz: z.object({ enabled: z.boolean(), answerDelayMinutes: wholeNumber.nonnegative('must be 0 or more'), signalsEveryOther: z.boolean() }),
  purge: z.object({ enabled: z.boolean(), retentionDays: wholeNumber.min(1, 'must be at least 1') }),
  sharedCalendarLink: z.url({ protocol: /^https$/, error: 'must be the calendar\'s https public link' }).optional()
})

export const teamSettingsSchema = trainingSettingsSchema.and(botSettingsSchema)

export type TrainingSettings = z.output<typeof trainingSettingsSchema>
export type BotSettings = z.output<typeof botSettingsSchema>
export type TeamSettings = TrainingSettings & BotSettings

/** What an empty database starts with, until an admin sets the team's own on the panel. */
export const DEFAULT_TEAM_SETTINGS: TeamSettings = {
  attendance: { reminderHoursBefore: 3, cancelHoursBefore: 1 },
  seasons: {
    winter: {
      startDate: { month: 9, day: 15 },
      location: { name: 'Park Arena' },
      practices: [{ day: 2, time: { hour: 20, minute: 30 } }, { day: 6, time: { hour: 21, minute: 0 } }],
      minAttendance: 8,
      keyRequestEnabled: true,
      throwingMinutesBefore: 0
    },
    summer: {
      startDate: { month: 5, day: 20 },
      location: { name: 'Beach Courts' },
      practices: [{ day: 0, time: { hour: 19, minute: 0 } }, { day: 3, time: { hour: 19, minute: 30 } }],
      minAttendance: 8,
      keyRequestEnabled: true,
      throwingMinutesBefore: 0
    }
  },
  enableTrainerMessages: true,
  llmEnabled: false,
  rulesQuiz: { enabled: false, answerDelayMinutes: 60, signalsEveryOther: false },
  purge: { enabled: false, retentionDays: 365 }
}
