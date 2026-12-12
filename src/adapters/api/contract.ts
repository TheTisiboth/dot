import { oc } from '@orpc/contract'
import { z } from 'zod'
import { teamSettingsSchema } from '#config/teamSettings'

// The panel validates its settings form with the schema the bot validates with
export { teamSettingsSchema }

// The panel's only import from src/ (DOT-014): zod schemas and oRPC, nothing else

const location = z.object({ name: z.string(), url: z.string().optional() })
const season = z.enum(['winter', 'summer'])
const difficulty = z.enum(['easy', 'medium', 'hard'])
const modes = z.array(z.enum(['outdoor', 'indoor']))

const check = z.discriminatedUnion('state', [
  z.object({ state: z.literal('armed'), at: z.date() }),
  z.object({ state: z.literal('fired'), at: z.date() }),
  z.object({ state: z.literal('skipped'), reason: z.string() })
])

const training = z.object({
  /** The regular start: what names the training in the calls that change it. */
  scheduledAt: z.date(),
  startsAt: z.date(),
  location,
  season,
  state: z.enum(['regular', 'moved', 'cancelled'])
})

/** The announcement's link and 👍 so far, once it is posted and the bot knows of it. */
const announced = z.object({ link: z.string().optional(), count: z.number().optional(), threshold: z.number() }).nullable()

const changed = z.object({ training, teamTold: z.boolean() })

const trainingAt = z.object({ scheduledAt: z.date() })

const attendanceYear = z.object({
  /** The years with at least one record, oldest first. */
  years: z.array(z.number()),
  records: z.array(z.object({ trainingAt: z.date(), season, location: z.string(), thumbsUp: z.number(), needed: z.number(), outcome: z.enum(['held', 'lowAttendance', 'cancelled']) })),
  summary: z.object({
    held: z.number(),
    lowAttendance: z.number(),
    cancelled: z.number(),
    average: z.number().nullable(),
    byWeekday: z.array(z.object({ weekday: z.number(), trainings: z.number(), average: z.number() }))
  })
})

const overview = z.object({
  training,
  announcement: z.discriminatedUnion('state', [
    /** The link opens it in Telegram, when the team chat is a supergroup. */
    z.object({ state: z.literal('posted'), link: z.string().optional() }),
    z.object({ state: z.literal('due'), at: z.date() }),
    z.object({ state: z.literal('missing') }),
    z.object({ state: z.literal('unreadable') })
  ]),
  /** The 👍 so far against the players needed, once the announcement is out and the chat readable. */
  count: z.object({ count: z.number(), threshold: z.number() }).nullable(),
  checks: z.object({ attendanceReminder: check.optional(), cancellationNotice: check.optional() }),
  quiz: z.object({ enabled: z.boolean(), mode: z.enum(['outdoor', 'indoor']), answerDue: z.object({ questionId: z.string(), at: z.date() }).nullable() }),
  health: z.record(z.string(), z.object({ status: z.enum(['ok', 'disabled', 'down']), error: z.string().optional() })),
  version: z.string(),
  startedAt: z.date()
})

export const contract = {
  /** Who is signed in. */
  me: oc.output(z.object({ telegramId: z.string(), name: z.string(), role: z.enum(['admin', 'owner']) })),
  /** What `/status` and `/health` say, now. */
  overview: oc.output(overview),
  /** The trainings of the next 8 weeks. */
  trainings: oc.output(z.array(training.extend({ announced }))),
  cancelTraining: oc.input(trainingAt).output(changed),
  /** A new start the same day and/or a new place; what is left out stays as scheduled. */
  moveTraining: oc.input(trainingAt.extend({
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM').optional(),
    location: z.object({
      name: z.string().trim().min(1, 'Place needs a name'),
      url: z.string().trim().refine(url => URL.canParse(url), 'Link must be a URL').optional()
    }).optional()
  }).refine(({ time, location }) => time !== undefined || location !== undefined, 'Give a new time, a new place, or both')).output(changed),
  undoOverride: oc.input(trainingAt).output(changed),
  settings: oc.output(teamSettingsSchema),
  /** The question bank with how often each was asked, and each mode's round. */
  quizQuestions: oc.output(z.object({
    questions: z.array(z.object({ id: z.string(), difficulty, modes, signal: z.boolean(), ref: z.string().nullable(), question: z.string(), asked: z.number(), lastAskedAt: z.date().nullable() })),
    rounds: z.array(z.object({ mode: z.enum(['outdoor', 'indoor']), round: z.number(), asked: z.number(), total: z.number() }))
  })),
  /** One question as the bot posts it; NOT_FOUND for an id the bank lacks. */
  quizQuestion: oc.input(z.object({ id: z.string() })).output(z.object({
    id: z.string(), difficulty, modes, signal: z.boolean(),
    /** The text sent before the poll when the question is too long for one. */
    intro: z.string().nullable(),
    poll: z.string(), options: z.array(z.string()), correctOptionId: z.number(),
    /** The answer as the bot replies it: Telegram HTML, escaped. */
    answerHtml: z.string(),
    /** Where the panel loads the photos from, when the question has them. */
    image: z.string().nullable(), answerImage: z.string().nullable(),
    askedAt: z.array(z.date())
  })),
  /** One year of the attendance history, for the chart. */
  attendance: oc.input(z.object({ year: z.number().int() })).output(attendanceYear),
  /** Validated with the bot's own schema, so a refusal reads as the bot's. */
  updateSettings: oc.input(teamSettingsSchema).output(teamSettingsSchema)
}
