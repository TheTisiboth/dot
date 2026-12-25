// The panel's only import from src/ (DOT-014): zod schemas and oRPC, nothing else
import { oc } from '@orpc/contract'
import { z } from 'zod'
import { botSettingsSchema, trainerSettingsSchema } from '#config/teamSettings'
import { POLL_LIMITS } from '#shared/pollLimits'

// The panel validates its settings forms with the schemas the bot validates with; a save goes back with the `version` it was opened with
const opened = z.object({ version: z.string() })
const trainerSettings = trainerSettingsSchema.and(opened)
const botSettings = botSettingsSchema.and(opened)
export { botSettings as botSettingsSchema, trainerSettings as trainerSettingsSchema }

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export const MODES = ['outdoor', 'indoor'] as const

const difficulty = z.enum(DIFFICULTIES)
const mode = z.enum(MODES)
const modes = z.array(mode)
const flagReason = z.enum(['wrongAnswer', 'unclear', 'typo', 'other'])

const role = z.enum(['guest', 'user', 'trainer', 'admin'])
const permission = z.enum(['usePanel', 'manageTrainings', 'editTrainerSettings', 'reviewQuizChanges', 'deleteTournaments', 'deleteTactics', 'editBotSettings', 'seeBotHealth'])

// Room left in the message for the level and modes before the question
const HEADER_ROOM = 300
const SOURCE_TITLE_MAX = 100
const NOT_BLANK = 'must not be blank'
const option = z.string().trim().min(1, NOT_BLANK).max(POLL_LIMITS.option, `at most ${POLL_LIMITS.option} characters, a poll option's limit`)
// The photos the bot may send: the hand-signal images it ships, never another file
const assetImage = z.string().regex(/^assets\/signals\/[\w-]+\.png$/, 'must be one of the shipped hand-signal images')

/** A question as the panel edits it, held to the limits the bot posts within; its id is the server's to give. */
export const quizQuestionSchema = z.object({
  difficulty,
  modes: modes.min(1, 'needs at least one mode'),
  ref: z.string().regex(/^\d+(\.\d+)*$/, 'a WFDF rule number, like 9.5.1').optional(),
  question: z.string().trim().min(1, NOT_BLANK).max(POLL_LIMITS.message - HEADER_ROOM, `at most ${POLL_LIMITS.message - HEADER_ROOM} characters`),
  answer: option,
  wrong: z.array(option).min(1, 'needs at least one wrong option').max(POLL_LIMITS.options - 1, `a poll has at most ${POLL_LIMITS.options} options`),
  explanation: z.string().trim().min(1, NOT_BLANK).max(POLL_LIMITS.message - HEADER_ROOM, `at most ${POLL_LIMITS.message - HEADER_ROOM} characters`).optional(),
  image: assetImage.optional(),
  answerImage: assetImage.optional(),
  source: z.object({ title: z.string().trim().min(1, NOT_BLANK).max(SOURCE_TITLE_MAX, `at most ${SOURCE_TITLE_MAX} characters`), url: z.string().refine(url => URL.canParse(url), 'must be a link, like https://example.com') }),
  signal: z.boolean()
}).refine(({ answer, wrong }) => {
  // The blank ones are refused as such
  const written = [answer, ...wrong].filter(Boolean)
  return new Set(written).size === written.length
}, { path: ['wrong'], message: 'the options must all differ' })
  // The answer is then the photo's caption, the right option and the source included
  .refine(({ answerImage, explanation = '' }) => answerImage === undefined || explanation.length <= POLL_LIMITS.caption - HEADER_ROOM, {
    path: ['explanation'], message: `at most ${POLL_LIMITS.caption - HEADER_ROOM} characters when the answer comes with a photo`
  })

const quizChange = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('create'), question: quizQuestionSchema }),
  z.object({ kind: z.literal('update'), question: quizQuestionSchema.and(z.object({ id: z.string() })), baseVersion: z.number().int() }),
  z.object({ kind: z.enum(['archive', 'unarchive']), id: z.string(), baseVersion: z.number().int() })
])

// Read back as stored, unchecked: a row older than today's limits must still load
const storedQuestion = z.object({
  id: z.string(), difficulty, modes, ref: z.string().optional(),
  question: z.string(), answer: z.string(), wrong: z.array(z.string()), explanation: z.string().optional(),
  image: z.string().optional(), answerImage: z.string().optional(), source: z.object({ title: z.string(), url: z.string() }), signal: z.boolean()
})

const location = z.object({ name: z.string(), url: z.string().optional() })
const season = z.enum(['winter', 'summer'])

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
  state: z.enum(['regular', 'extra', 'moved', 'cancelled']),
  /** What it is instead of a training, as the team was told. */
  title: z.string().optional()
})

/** The announcement's link and 👍 so far, once it is posted and the bot knows of it. */
const announced = z.object({ link: z.string().optional(), count: z.number().optional(), threshold: z.number() }).nullable()

/** `failed`: the change is saved, but the message to the team did not go out. */
const changed = z.object({ training, teamTold: z.enum(['told', 'notAnnounced', 'failed']) })

const trainingAt = z.object({ scheduledAt: z.date() })

/** What became of one post; why it failed stays in the bot's log. */
const post = z.discriminatedUnion('status', [
  z.object({ status: z.literal('sent') }),
  z.object({ status: z.literal('skipped'), reason: z.string() }),
  z.object({ status: z.literal('failed') })
])

const date = z.iso.date('Date must be YYYY-MM-DD')
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM')
const place = z.object({
  name: z.string().trim().min(1, 'Place needs a name'),
  url: z.string().trim().refine(url => URL.canParse(url), 'Map link must be a link, like https://example.com').optional()
})

/** A one-off training, on a day without one. */
export const extraTrainingSchema = z.object({ date, time, location: place })

const attendanceYear = z.object({
  /** The years with at least one record, oldest first. */
  years: z.array(z.number()),
  records: z.array(z.object({ trainingAt: z.date(), season, location: z.string(), thumbsUp: z.number(), needed: z.number(), outcome: z.enum(['held', 'lowAttendance', 'cancelled']), joined: z.boolean().nullable() })),
  summary: z.object({
    held: z.number(),
    lowAttendance: z.number(),
    cancelled: z.number(),
    average: z.number().nullable(),
    byWeekday: z.array(z.object({ weekday: z.number(), trainings: z.number(), average: z.number() }))
  }),
  /** What the one asking joined, of the trainings not cancelled whose reactions are known; null for a guest. */
  mine: z.object({ trainings: z.number(), joined: z.number(), byWeekday: z.array(z.object({ weekday: z.number(), trainings: z.number(), joined: z.number() })) }).nullable()
})

const votes = { voters: z.number(), correct: z.number() }

const quizProgress = z.object({
  /** Every poll that got a vote, oldest first. Rates go from 0 to 1. */
  quizzes: z.array(z.object({ questionId: z.string(), question: z.string().nullable(), askedAt: z.date(), ...votes, trend: z.number().nullable() })),
  recent: z.object({ rate: z.number(), quizzes: z.number() }).nullable(),
  previousRate: z.number().nullable(),
  missingForTrend: z.number(),
  byDifficulty: z.array(z.object({ difficulty, quizzes: z.number(), rate: z.number() })),
  missed: z.array(z.object({ questionId: z.string(), question: z.string(), answer: z.string(), ...votes }))
})

const overview = z.object({
  training,
  announcement: z.discriminatedUnion('state', [
    /** The link opens it in Telegram, when the team chat is a supergroup. */
    z.object({ state: z.literal('posted'), link: z.string().optional() }),
    z.object({ state: z.literal('due'), at: z.date() }),
    z.object({ state: z.literal('missing') }),
    z.object({ state: z.literal('unreadable') }),
    /** The training posts are off: none goes out by itself. */
    z.object({ state: z.literal('off') })
  ]),
  /** The 👍 so far against the players needed, once the announcement is out and the history readable; none for a cancelled training. */
  count: z.object({ count: z.number(), threshold: z.number() }).nullable(),
  /** Whether the one asking gave 👍 on the announcement; never for a guest. */
  joined: z.boolean(),
  checks: z.object({ attendanceReminder: check.optional(), cancellationNotice: check.optional() }),
  quiz: z.object({
    enabled: z.boolean(), mode, answerDue: z.object({ questionId: z.string(), at: z.date() }).nullable(),
    /** The newest poll; `question` is null once the bank no longer has it, `votes` until someone votes. */
    latest: z.object({
      questionId: z.string(), question: z.string().nullable(), askedAt: z.date(), answered: z.boolean(),
      votes: z.object(votes).nullable()
    }).nullable()
  }),
  /** For admins only. */
  bot: z.object({
    health: z.record(z.string(), z.object({ status: z.enum(['ok', 'disabled', 'down']), error: z.string().optional() })),
    version: z.string(),
    startedAt: z.date()
  }).nullable()
})

const SHORT_TEXT_MAX = 100
const LONG_TEXT_MAX = 2000
const remark = z.string().trim().max(SHORT_TEXT_MAX, `at most ${SHORT_TEXT_MAX} characters`)
const shortText = remark.min(1, NOT_BLANK)
// Anyone on the team types it and everyone may click it: never a javascript: link
const webLink = z.url({ protocol: /^https?$/, error: 'must be a link, like https://example.com' })
const day = z.iso.date('pick a day')
/** Left out, or only spaces: not known yet, which is null. */
const orUnknown = <Schema extends z.ZodType>(schema: Schema) => schema.nullish().transform(value => value === undefined || value === '' ? null : value)

/** In euros. */
const fee = z.number().min(0, 'must not be negative')

const division = z.enum(['softMixed', 'realMixed', 'open', 'women'])
const format = z.enum(['fours', 'fives', 'sixes', 'sevens'])
const surface = z.enum(['grass', 'sand', 'indoorHall', 'indoorSand', 'astroTurfLong', 'astroTurfShort'])
const level = z.enum(['low', 'medium', 'high', 'all'])
const applicationStatus = z.enum(['notApplied', 'applied', 'waitingList', 'acceptedNotReplied', 'acceptedNotConfirmed', 'confirmed', 'notAccepted', 'cancelled'])
const matching = z.enum(['fmp', 'mmp'], 'pick one')

/** A tournament as the panel edits it: its name, first day, place and who applies are needed, the rest may come later. */
export const tournamentSchema = z.object({
  name: shortText,
  startDate: day,
  endDate: orUnknown(day),
  location: shortText,
  locationUrl: orUnknown(webLink),
  division: orUnknown(division),
  format: orUnknown(format),
  surface: orUnknown(surface),
  level: orUnknown(level),
  teamFee: orUnknown(fee),
  playerFee: orUnknown(fee),
  applyBy: orUnknown(day),
  website: orUnknown(webLink),
  telegramGroup: orUnknown(webLink),
  timePlan: orUnknown(webLink),
  applicantIds: z.array(z.number().int()).min(1, 'pick who applies'),
  notes: orUnknown(z.string().trim().max(LONG_TEXT_MAX, `at most ${LONG_TEXT_MAX} characters`))
}).transform(({ endDate, ...details }) => ({ ...details, endDate: endDate ?? details.startDate })).refine(({ startDate, endDate }) => endDate >= startDate, { path: ['endDate'], message: 'must not be before the first day' })

// Read back as stored, unchecked: a row older than today's limits must still load
const storedTournament = z.object({
  name: z.string(), startDate: z.string(), endDate: z.string(), location: z.string(), locationUrl: z.string().nullable(),
  division: division.nullable(), format: format.nullable(), surface: surface.nullable(), level: level.nullable(),
  teamFee: z.number().nullable(), playerFee: z.number().nullable(), applyBy: z.string().nullable(),
  website: z.string().nullable(), telegramGroup: z.string().nullable(), timePlan: z.string().nullable(), applicantIds: z.array(z.number()), notes: z.string().nullable()
})

const matchingCount = z.object({ in: z.number(), maybe: z.number() })

const tournament = z.object({
  id: z.number(),
  details: storedTournament,
  /** Who is in charge of applying, by name; none for a guest. The username, when they have one, leads to their Telegram chat. */
  applicants: z.array(z.object({ id: z.number(), name: z.string(), username: z.string().nullable() })),
  status: applicationStatus,
  /** What an edit of the details is made on. */
  version: z.number(),
  headcount: z.object({ fmp: matchingCount, mmp: matchingCount, /** Who did not say what they play as. */ unset: matchingCount, out: z.number() }),
  /** Who answered, in the order they did; none for a guest, who only gets the headcount. */
  players: z.array(z.object({
    id: z.number(), name: z.string(), availability: z.enum(['in', 'maybe', 'out']), matching: matching.nullable(), note: z.string().nullable(),
    /** The member who added a pickup; null for a member, who answered for themselves. */
    addedBy: z.string().nullable(),
    captain: z.boolean(),
    /** Whether it is the answer of the one asking. */
    mine: z.boolean()
  }))
})

const tournamentId = z.object({ id: z.number().int() })
const note = orUnknown(remark)

/** Whether the one asking can play: who joins says what they play as. */
export const availabilitySchema = z.discriminatedUnion('availability', [
  tournamentId.extend({ availability: z.enum(['in', 'maybe']), matching, note }),
  tournamentId.extend({ availability: z.literal('out'), matching: orUnknown(matching), note })
])

/** A player from outside the panel, by name. */
export const pickupSchema = tournamentId.extend({ name: shortText, availability: z.enum(['in', 'maybe']), matching, note })

export const SIDES = ['offence', 'defence'] as const
export const TACTIC_MODES = ['indoor', 'outdoor'] as const
/** What an upload may be, for the browser's file picker and the server alike. */
export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
export const VIDEO_TYPES = ['video/mp4', 'video/webm'] as const
// A few minutes of phone video; the Pi's disk holds them all
export const UPLOAD_MAX_MB = 50

const TACTIC_TEXT_MAX = 5000
const JOB_MAX = 500
const TACTIC_ITEMS_MAX = 20
const atMost = <Item extends z.ZodType>(item: Item) => z.array(item).max(TACTIC_ITEMS_MAX, `at most ${TACTIC_ITEMS_MAX}`)
/** One text a line, blank ones left out. Checked as a whole: its errors show under the one field they are typed in. */
const textLines = z.array(z.string()).transform(lines => lines.map(line => line.trim()).filter(line => line !== ''))
  .refine(lines => lines.length <= TACTIC_ITEMS_MAX, `at most ${TACTIC_ITEMS_MAX} lines`)
  .refine(lines => lines.every(line => line.length <= SHORT_TEXT_MAX), `at most ${SHORT_TEXT_MAX} characters a line`)
// The names the server gives uploads, so never a path out of their folder
const PICTURE_NAME = /^[\da-f-]{36}\.(jpg|png|webp|gif)$/
const uploadName = z.string().regex(/^[\da-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$/, 'must be an uploaded picture or video')

/** A tactic as the panel edits it: the lists may be empty, the cover left out. */
export const tacticSchema = z.object({
  title: shortText,
  side: z.enum(SIDES, 'pick one'),
  modes: z.array(z.enum(TACTIC_MODES)).min(1, 'pick at least one'),
  summary: shortText,
  description: z.string().trim().min(1, NOT_BLANK).max(TACTIC_TEXT_MAX, `at most ${TACTIC_TEXT_MAX} characters`),
  cover: orUnknown(z.string().regex(PICTURE_NAME, 'must be an uploaded picture')),
  goals: textLines,
  roles: atMost(z.object({ name: shortText, job: z.string().trim().min(1, NOT_BLANK).max(JOB_MAX, `at most ${JOB_MAX} characters`) })),
  aliases: textLines,
  media: atMost(z.object({ file: uploadName, caption: remark })),
  links: atMost(z.object({ label: shortText, url: webLink }))
})

// Read back as stored, unchecked: a row older than today's limits must still load
const storedTactic = z.object({
  title: z.string(), side: z.enum(SIDES), modes: z.array(z.enum(TACTIC_MODES)), summary: z.string(), description: z.string(), cover: z.string().nullable(),
  goals: z.array(z.string()), roles: z.array(z.object({ name: z.string(), job: z.string() })), aliases: z.array(z.string()),
  media: z.array(z.object({ file: z.string(), caption: z.string() })), links: z.array(z.object({ label: z.string(), url: z.string() }))
})

const tacticId = z.object({ id: z.number().int() })

// Which permission each procedure needs is the router's
export const contract = {
  /** Who is signed in, and what they may do. The panel hides the rest; the API is what refuses it. */
  me: oc.output(z.object({ telegramId: z.string(), name: z.string(), picture: z.string().optional(), role, permissions: z.array(permission) })),
  /** What `/status` says, now. */
  overview: oc.output(overview),
  /** The trainings of the next 8 weeks, and the extra ones after. */
  trainings: oc.output(z.array(training.extend({
    announced,
    /** Whether `announceTraining` would take it. */
    announceable: z.boolean(),
    /** Who cancelled or moved it, by name; never for a guest. */
    changedBy: z.string().optional(),
    /** Why it is cancelled, as the team was told. */
    cancelReason: z.string().optional()
  }))),
  /** The trainings of a month, for whoever uses the panel: past days as they were recorded, then as planned now. */
  monthTrainings: oc.input(z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM') })).output(z.array(z.object({ startsAt: z.date(), location, cancelled: z.boolean(), cancelReason: z.string().optional(), title: z.string().optional() }))),
  /** Where anyone opens the shared calendar and subscribes to it; null when not set. */
  sharedCalendarLink: oc.output(z.string().nullable()),
  /** Sends now what goes out the day before, quiz aside; only once per training. A failed announcement keeps the others back, and can be tried again. */
  announceTraining: oc.input(trainingAt).output(z.object({ announcement: post, keyRequest: post, trainerRequest: post })),
  /** `reason`: why, told to the team with the cancel. */
  cancelTraining: oc.input(trainingAt.extend({ reason: orUnknown(remark) })).output(changed),
  /** A new start the same day, a new place and/or what it is instead of a training (`title`); what is left out stays as it is. */
  moveTraining: oc.input(trainingAt.extend({ time: time.optional(), location: place.optional(), title: shortText.optional() })
    .refine(({ time, location, title }) => time !== undefined || location !== undefined || title !== undefined, 'Give a new time, place or title')).output(changed),
  undoOverride: oc.input(trainingAt).output(changed),
  /** What an extra training on `date` starts from: the time and place usual in its season. */
  usualTraining: oc.input(z.object({ date })).output(z.object({ time, location })),
  /** A one-off training, refused in the past or on a day that has one. */
  addTraining: oc.input(extraTrainingSchema).output(z.object({ training })),
  /** How well the team answers the quiz, over time. */
  quizProgress: oc.output(quizProgress),
  /** The question bank, archived questions too, with how often each was asked, and by how many people flagged. */
  quizQuestions: oc.output(z.object({
    /** Whether questions can be flagged: without it, the panel shows nothing about flags. */
    questions: z.array(z.object({ id: z.string(), difficulty, modes, signal: z.boolean(), ref: z.string().nullable(), question: z.string(), archived: z.boolean(), version: z.number(), asked: z.number(), lastAskedAt: z.date().nullable(), flags: z.number() }))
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
    askedAt: z.array(z.date()),
    /** Newest first, without who made them. */
    flags: z.array(z.object({ reason: flagReason, flaggedAt: z.date() }))
  })),
  /** A question's fields as stored, for its edit form, with the version an edit is made on. */
  quizDraft: oc.input(z.object({ id: z.string() })).output(storedQuestion.extend({ archived: z.boolean(), version: z.number() })),
  /** A reviewer's change applies at once, answering the question's id; anyone else's becomes a request, answering the request's. A refusal is BAD_REQUEST naming why. */
  submitQuizChange: oc.input(quizChange).output(z.union([z.object({ applied: z.string() }), z.object({ requested: z.number() })])),
  /** The change requests, newest first: all for a reviewer, anyone else's own for them. */
  quizRequests: oc.output(z.array(z.object({
    id: z.number(),
    kind: z.enum(['create', 'update', 'archive', 'unarchive']),
    questionId: z.string(),
    question: z.string(),
    /** The right option as it would be; null for an archive or unarchive. */
    answer: z.string().nullable(),
    /** What approving it would change; null once reviewed. */
    effect: z.object({ stale: z.boolean(), changes: z.array(z.object({ field: z.string(), removed: z.array(z.string()), added: z.array(z.string()) })) }).nullable(),
    requester: z.string(),
    status: z.enum(['pending', 'approved', 'rejected']),
    reason: z.string().nullable(),
    createdAt: z.date(),
    reviewedAt: z.date().nullable()
  }))),
  /** A reviewer's decision on a request. */
  reviewQuizRequest: oc.input(z.discriminatedUnion('decision', [
    z.object({ id: z.number().int(), decision: z.literal('approve') }),
    z.object({ id: z.number().int(), decision: z.literal('reject'), reason: z.string().trim().min(1, 'say why, the requester sees it') })
  ])).output(z.object({ status: z.enum(['approved', 'rejected']) })),
  /** One year of the attendance history, for the chart, and which trainings the one asking joined. */
  attendance: oc.input(z.object({ year: z.number().int() })).output(attendanceYear),
  /** Seasons and attendance checks. Validated with the bot's own schema, so a refusal reads as the bot's. A save is refused when they changed since `version`. */
  trainerSettings: oc.output(trainerSettings),
  updateTrainerSettings: oc.input(trainerSettings).output(trainerSettings),
  /** How the bot works; a save as for the trainers' ones. */
  botSettings: oc.output(botSettings),
  updateBotSettings: oc.input(botSettings).output(botSettings),
  /** Every tournament, soonest first, past ones included. */
  tournaments: oc.output(z.array(tournament)),
  /** Who can be in charge of applying: whoever logged in to the panel; none for a guest. */
  tournamentMembers: oc.output(z.array(z.object({ id: z.number(), name: z.string(), /** Whether it is the one asking. */ mine: z.boolean() }))),
  /** Refused with a first day in the past. Posted in the tournament chat, if there is one; `withAnswers`: with buttons to answer there. `failed`: it is saved, but not posted. */
  addTournament: oc.input(z.object({ details: tournamentSchema, withAnswers: z.boolean() })).output(tournamentId.extend({ teamTold: z.enum(['told', 'notTold', 'failed']) })),
  /** Refused when someone edited it since `baseVersion`, or when it moves the first or last day to the past. `captainIds` are players; left out, the captains stay. */
  updateTournament: oc.input(tournamentId.extend({ baseVersion: z.number().int(), details: tournamentSchema, captainIds: z.array(z.number().int()).optional() })).output(tournamentId),
  /** Apart from the details: saving a form opened earlier must not put an old status back. */
  setTournamentStatus: oc.input(tournamentId.extend({ status: applicationStatus })).output(tournamentId),
  /** Its players go with it. */
  deleteTournament: oc.input(tournamentId).output(tournamentId),
  /** Whether the one asking can play, replacing what they said before. */
  setAvailability: oc.input(availabilitySchema).output(tournamentId),
  /** Adds a player from outside the panel, by name. */
  addPickup: oc.input(pickupSchema).output(tournamentId),
  /** Takes a pickup off the list, never a member's answer. */
  removePickup: oc.input(z.object({ playerId: z.number().int() })).output(tournamentId),
  /** The tactic library, by title. Its pictures and videos are at `/files/<name>`, and uploaded by a POST to `/files`. */
  tactics: oc.output(z.array(tacticId.extend({ details: storedTactic, /** What an edit is made on. */ version: z.number() }))),
  /** Refused when one of its files is not there. Posted in the tactic topic, if there is one; `failed`: it is saved, but not posted. */
  addTactic: oc.input(tacticSchema).output(tacticId.extend({ teamTold: z.enum(['told', 'notTold', 'failed']) })),
  /** Refused when someone edited it since `baseVersion`, or when one of its files is not there. */
  updateTactic: oc.input(tacticId.extend({ baseVersion: z.number().int(), details: tacticSchema })).output(tacticId),
  deleteTactic: oc.input(tacticId).output(tacticId)
}
