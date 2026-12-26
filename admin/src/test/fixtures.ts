import { type ApiOutputs } from '@/lib/orpc'

export type Me = ApiOutputs['me']
type Overview = ApiOutputs['overview']
type Trainings = ApiOutputs['trainings']
export type TrainerSettings = ApiOutputs['trainerSettings']
type BotSettings = ApiOutputs['botSettings']
type AttendanceYear = ApiOutputs['attendance']
type QuizProgress = ApiOutputs['quizProgress']
type Catalog = ApiOutputs['quizQuestions']
type Question = ApiOutputs['quizQuestion']
type Draft = ApiOutputs['quizDraft']
type Requests = ApiOutputs['quizRequests']
type Tournament = ApiOutputs['tournaments'][number]
type Tactic = ApiOutputs['tactics'][number]

export const PLAYER: Me = { telegramId: '3', name: 'Kim', role: 'user', permissions: ['usePanel'] }
export const TRAINER: Me = { telegramId: '1', name: 'Sam', role: 'trainer', permissions: [...PLAYER.permissions, 'manageTrainings', 'editTrainerSettings', 'reviewQuizChanges', 'deleteTournaments', 'deleteTactics'] }
export const ADMIN: Me = { telegramId: '2', name: 'Alex', role: 'admin', permissions: [...TRAINER.permissions, 'editBotSettings', 'seeBotHealth'] }
export const PLACE = { name: 'Beach Courts' }
export const POST_LINK = 'https://t.me/c/1234/42'
export const TRAININGS_PAGE = '/trainings'
export const MISSING_PLAYERS = '5 players in, 3 more needed (of 8)'
export const REQUESTS_PAGE = 'Quiz requests'
export const QUESTION_PAGE = '/quiz/pick_up'
export const OVERVIEW: Overview = {
  training: { scheduledAt: new Date(2027, 5, 9, 19, 0), startsAt: new Date(2027, 5, 9, 19, 30), location: PLACE, season: 'summer', state: 'moved' },
  announcement: { state: 'posted', link: POST_LINK },
  count: { count: 5, threshold: 8 },
  joined: false,
  checks: { attendanceReminder: { state: 'armed', at: new Date(2027, 5, 9, 16, 30) } },
  quiz: { enabled: true, mode: 'outdoor', answerDue: null, latest: null },
  bot: { health: { telegram: { status: 'ok' }, ollama: { status: 'down', error: 'disconnected' } }, version: '9.9.9', startedAt: new Date(2027, 5, 1) }
}
export const NEXT = new Date(2027, 5, 9, 19, 0)
const SEASON = { startDate: { month: 4, day: 1 }, location: PLACE, practices: [{ day: 3, time: { hour: 19, minute: 30 } }], minAttendance: 8, keyRequestEnabled: false, throwingMinutesBefore: 15 }
export const PICK_UP_QUESTION = 'Who picks up the disc?'
export const STALL_QUESTION = 'How fast is a stall count?'
export const PROGRESS: QuizProgress = {
  quizzes: [
    { questionId: 'pick_up', question: PICK_UP_QUESTION, askedAt: new Date(2027, 4, 1, 19, 30), voters: 10, correct: 5, trend: null },
    { questionId: 'stall_count', question: STALL_QUESTION, askedAt: new Date(2027, 4, 3, 19, 30), voters: 8, correct: 2, trend: 0.39 }
  ],
  recent: { rate: 0.62, quizzes: 10 },
  previousRate: 0.55,
  missingForTrend: 0,
  byDifficulty: [{ difficulty: 'easy', quizzes: 1, rate: 0.5 }, { difficulty: 'hard', quizzes: 1, rate: 0.25 }],
  missed: [{ questionId: 'stall_count', question: STALL_QUESTION, answer: 'One count a second', voters: 8, correct: 2 }]
}
export const ATTENDANCE: AttendanceYear = {
  years: [2026, 2027],
  records: [
    { trainingAt: new Date(2026, 5, 3, 19, 30), season: 'summer', location: PLACE.name, thumbsUp: 9, needed: 8, outcome: 'held', joined: true },
    { trainingAt: new Date(2026, 5, 7, 19, 0), season: 'summer', location: PLACE.name, thumbsUp: 0, needed: 8, outcome: 'cancelled', joined: false }
  ],
  summary: { held: 1, lowAttendance: 0, cancelled: 1, average: 9, byWeekday: [{ weekday: 3, trainings: 1, average: 9 }] },
  mine: { trainings: 1, joined: 1, byWeekday: [{ weekday: 3, trainings: 1, joined: 1 }] }
}
export const SIGNAL_QUESTION = 'What does this signal mean?'
export const OLD_QUESTION = 'What did the old rule say?'
export const CATALOG: Catalog = {
  questions: [
    { id: 'pick_up', difficulty: 'easy', modes: ['outdoor', 'indoor'], signal: false, ref: '9.1', question: PICK_UP_QUESTION, archived: false, version: 3, asked: 3, lastAskedAt: new Date(2027, 4, 5), flags: 0 },
    { id: 'stall_count', difficulty: 'hard', modes: ['outdoor'], signal: false, ref: null, question: STALL_QUESTION, archived: false, version: 1, asked: 0, lastAskedAt: null, flags: 2 },
    { id: 'foul_signal', difficulty: 'medium', modes: ['outdoor', 'indoor'], signal: true, ref: null, question: SIGNAL_QUESTION, archived: false, version: 1, asked: 1, lastAskedAt: new Date(2027, 4, 1), flags: 0 },
    { id: 'old_rule', difficulty: 'easy', modes: ['outdoor'], signal: false, ref: null, question: OLD_QUESTION, archived: true, version: 2, asked: 4, lastAskedAt: new Date(2026, 4, 1), flags: 1 }
  ]
}
export const RIGHT_OPTION = 'Any offensive player'
export const RIGHT_LABEL = 'Right option'
export const WRONG_OPTION = 'The marker'
export const REJECTED_REASON = 'Still asked'
export const QUESTION: Question = {
  id: 'pick_up', difficulty: 'easy', modes: ['outdoor'], signal: false, intro: null, poll: '🟢 Easy · 🌳 Outdoor\n\nWho picks up the disc?',
  options: [RIGHT_OPTION, WRONG_OPTION], correctOptionId: 0, answerHtml: `<b>Answer</b>\n<tg-spoiler>✅ ${RIGHT_OPTION}</tg-spoiler>`,
  image: null, answerImage: null, askedAt: [new Date(2027, 4, 5, 18, 0)], flags: []
}
export const DRAFT_QUESTION = {
  id: 'pick_up', difficulty: 'easy' as const, modes: ['outdoor' as const], question: PICK_UP_QUESTION, answer: RIGHT_OPTION, wrong: [WRONG_OPTION],
  source: { title: 'WFDF Rules', url: 'https://rules.wfdf.org' }, signal: false
}
export const DRAFT: Draft = { ...DRAFT_QUESTION, archived: false, version: 3 }
const EFFECT = { stale: false, changes: [{ field: 'Wrong options', removed: [WRONG_OPTION], added: ['The thrower'] }] }
export const REQUESTS: Requests = [
  { id: 7, kind: 'update', questionId: 'pick_up', question: PICK_UP_QUESTION, answer: RIGHT_OPTION, effect: EFFECT, requester: 'Alex', status: 'pending', reason: null, createdAt: new Date(2027, 4, 2), reviewedAt: null },
  { id: 6, kind: 'archive', questionId: 'stall_count', question: STALL_QUESTION, answer: null, effect: null, requester: 'Alex', status: 'rejected', reason: REJECTED_REASON, createdAt: new Date(2027, 4, 1), reviewedAt: new Date(2027, 4, 1) }
]
export const TRAINER_SETTINGS: TrainerSettings = {
  attendance: { postsEnabled: true, reminderEnabled: true, reminderHoursBefore: 3, cancelNoticeEnabled: true, cancelHoursBefore: 1, trainerRequestEnabled: true },
  seasons: { winter: { ...SEASON, startDate: { month: 10, day: 1 } }, summer: SEASON },
  rulesQuiz: { enabled: true, answerDelayMinutes: 60, signalsEveryOther: false, requestNoticesEnabled: true },
  tournaments: { postsEnabled: true, deadlineReminderEnabled: true, reminderDaysBefore: 7 },
  tactics: { postsEnabled: true },
  version: 'opened'
}
export const BOT_SETTINGS: BotSettings = { version: 'opened', llmEnabled: false, purge: { enabled: false, retentionDays: 365 } }
export const USUAL: ApiOutputs['usualTraining'] = { time: '19:30', location: { name: PLACE.name, url: 'https://maps.example/beach' } }
export const TRAININGS: Trainings = [
  { scheduledAt: NEXT, startsAt: NEXT, location: PLACE, season: 'summer', state: 'regular', announced: { link: POST_LINK, count: 5, threshold: 8 }, announceable: false },
  { scheduledAt: new Date(2027, 5, 13, 19, 0), startsAt: new Date(2027, 5, 13, 19, 0), location: PLACE, season: 'summer', state: 'cancelled', changedBy: 'Ana', cancelReason: 'Test game', announced: null, announceable: false }
]

const pad = (value: number) => String(value).padStart(2, '0')
/** The day this many days from today, as YYYY-MM-DD. */
export const dayIn = (days: number): string => {
  const now = new Date()
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
}
export const MEMBERS: ApiOutputs['tournamentMembers'] = [{ id: 1, name: 'Sam', mine: false }, { id: 2, name: PLAYER.name, mine: true }]
export const tournamentWith = ({ details, ...rest }: Partial<Omit<Tournament, 'details'>> & { details?: Partial<Tournament['details']> } = {}): Tournament => ({
  id: 1,
  details: {
    name: 'Summer Cup', startDate: dayIn(60), endDate: dayIn(61), location: 'Berlin', locationUrl: null, division: 'softMixed', format: 'fives', surface: 'sand', level: 'all',
    teamFee: 200, playerFee: null, applyBy: dayIn(30), website: 'https://cup.example', telegramGroup: null, timePlan: null, applicantIds: [1], notes: null, ...details
  },
  applicants: [{ id: 1, name: 'Sam', username: 'sam_ultimate' }],
  status: 'notApplied',
  version: 1,
  headcount: { fmp: { in: 1, maybe: 1 }, mmp: { in: 1, maybe: 0 }, unset: { in: 0, maybe: 0 }, out: 1 },
  players: [
    { id: 1, name: 'Alex', availability: 'in', matching: 'fmp', note: 'only Sunday', addedBy: null, captain: false, mine: false },
    { id: 2, name: 'Anja', availability: 'in', matching: 'mmp', note: null, addedBy: 'Alex', captain: false, mine: false },
    { id: 3, name: 'Robin', availability: 'maybe', matching: 'fmp', note: null, addedBy: null, captain: false, mine: false },
    { id: 4, name: 'Jo', availability: 'out', matching: null, note: null, addedBy: null, captain: false, mine: false }
  ],
  ...rest
})
export const tacticWith = ({ details, ...rest }: Partial<Omit<Tactic, 'details'>> & { details?: Partial<Tactic['details']> } = {}): Tactic => ({
  id: 1,
  version: 1,
  details: {
    title: 'Force-right Zone', side: 'defence', modes: ['indoor'], summary: 'Trap them on the right', description: 'Force the disc to the right.', cover: null,
    goals: ['Trap the handler'], roles: [{ name: 'Loose Wing', job: 'Poaches overheads' }], aliases: [], media: [], links: [{ label: 'Zone basics', url: 'https://example.com' }], ...details
  },
  ...rest
})
