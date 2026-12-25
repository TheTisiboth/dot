import { mkdtempSync } from 'node:fs'
import { type ServerResponse, createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Bot, type Transformer } from 'grammy'
import { buildApp } from '#app'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { seedQuizQuestions } from '#adapters/db/quizBank'
import { quizFlags } from '#adapters/db/quizFlags'
import { quizPosts } from '#adapters/db/quizPosts'
import { sentPosts } from '#adapters/db/sentPosts'
import { sessions } from '#adapters/db/sessions'
import { tacticRows } from '#adapters/db/tactics'
import { tournamentRows } from '#adapters/db/tournaments'
import { SESSION_TTL_MS } from '#panel/domain/access'
import { QUIZ_QUESTIONS } from '#quiz/data/index'
import { DAY_MS, HOUR_MS } from '#shared/time'
import { memberActor } from '#training/domain/reaction'
import { type ApplicationStatus, type TournamentDetails } from '#tournament/domain/tournament'
import { type TacticDetails } from '#tactic/domain/tactic'
import { testConfig } from '#test/fixtures/config'
import { migratedDatabase } from '#test/helpers/database'

// `npm run panel:mock-telegram`: the panel with a fake login. In test/, so .dockerignore keeps it out of the image

const PORT = 3015
// Any name under .localhost is this machine, without DNS, with cookies apart from localhost's
const PANEL_URL = `http://dev.localhost:${PORT}`
const APP_PORT = 3016
const BOT_ID = 1
const GUEST_KEY = 'demo-guest-key-only-on-this-machine'
const OWNER = { telegramId: '15', name: 'Owner', chats: [] }

const config = testConfig({
  // A supergroup's, as the real one: only their messages have a link
  TEAM_CHAT_ID: '-1001234',
  // Its folder takes the uploads; the database itself is in memory
  DATABASE_URL: `file:${join(mkdtempSync(join(tmpdir(), 'dot-demo-')), 'dot.db')}`,
  TOURNAMENT_CHAT_ID: '-500', TOURNAMENT_CHAT_THREAD_ID: '24', TACTIC_CHAT_THREAD_ID: '31',
  PANEL_URL, PANEL_OIDC_CLIENT_ID: 'demo', PANEL_OIDC_CLIENT_SECRET: 'demo', OWNER_TELEGRAM_ID: OWNER.telegramId, PANEL_GUEST_KEY: GUEST_KEY
})
const { teamChat: { chatId: team }, trainerChat: { chatId: trainers }, adminChatId: admins } = config.telegram

interface Person { telegramId: string; name: string; username?: string; chats: string[] }

const PEOPLE: Person[] = [
  { telegramId: '11', name: 'User', chats: [team] },
  { telegramId: '12', name: 'Second user', chats: [team] },
  { telegramId: '13', name: 'Trainer', username: 'telegram', chats: [team, trainers] },
  { telegramId: '14', name: 'Admin', chats: [team, trainers, admins] },
  OWNER,
  { telegramId: '16', name: 'Stranger', chats: [] }
]
const CHAT_NAMES = new Map([[team, 'team chat'], [trainers, 'trainer chat'], [admins, 'admin chat'], [config.rulesChat?.chatId, 'rules chat'], [config.tournamentChat?.chatId, 'tournament chat'], [OWNER.telegramId, 'owner, in private']])

// Above the sample quiz polls' ids
let nextMessageId = 1000

const answerTo = async (method: string, payload: Record<string, unknown>, signal?: { addEventListener: (type: 'abort', listener: () => void) => void }): Promise<unknown> => {
  if (method === 'getMe') return { id: BOT_ID, is_bot: true, first_name: 'Dot', username: 'dot_bot' }
  if (method === 'getUpdates') {
    if ('timeout' in payload) await new Promise<void>(resolve => { signal?.addEventListener('abort', resolve) })
    return []
  }
  if (method === 'getChatMember') {
    if (payload.user_id === BOT_ID) return { status: 'administrator' }
    const person = PEOPLE.find(({ telegramId }) => telegramId === String(payload.user_id))
    return { status: person?.chats.includes(String(payload.chat_id)) ? 'member' : 'left' }
  }
  if (!method.startsWith('send') && method !== 'editMessageText') return true
  console.log(`${method === 'editMessageText' ? '✏️ Edited in' : '📨 To'} the ${CHAT_NAMES.get(String(payload.chat_id)) ?? payload.chat_id}:\n${String(payload.text ?? payload.caption ?? payload.question ?? method)}\n`)
  return { message_id: nextMessageId++ }
}

const bot = new Bot(config.telegram.token)
// The library boundary: each method's result type is generic over the method name
bot.api.config.use(async (_prev, method, payload, signal) => ({ ok: true, result: await answerTo(method, payload, signal) }) as Awaited<ReturnType<Transformer>>)

const database = await migratedDatabase()
await seedQuizQuestions(database, QUIZ_QUESTIONS)
for (const [index, reason] of (['wrongAnswer', 'unclear', 'typo'] as const).entries()) {
  // Two people on the first question, one on the next
  await quizFlags(database).record({ questionId: QUIZ_QUESTIONS[Math.max(0, index - 1)].id, reason, flaggedAt: new Date(Date.now() - index * DAY_MS) }, PEOPLE[index].telegramId)
}
const { rulesChat } = config
if (rulesChat) {
  // Voters and right votes of each past quiz, two a week, oldest first
  const sampleVotes = [[14, 6], [11, 3], [17, 10], [9, 4], [13, 5], [16, 9], [12, 7], [8, 2], [15, 9], [18, 8], [10, 6], [14, 9], [4, 4], [17, 9], [13, 9], [19, 12], [11, 5], [16, 12], [12, 9], [20, 13], [15, 12], [9, 5], [18, 14], [16, 13]]
  const posts = sampleVotes.map((_, index) => {
    const postedAt = new Date(Date.now() - (sampleVotes.length - index) * 3.5 * DAY_MS)
    return { messageId: index + 1, questionId: QUIZ_QUESTIONS[index * 7].id, postedAt, answeredAt: new Date(postedAt.getTime() + HOUR_MS), pollId: `poll-${index}` }
  })
  const store = quizPosts(database)
  await database.quizPost.createMany({ data: posts.map(post => ({ ...rulesChat, ...post })) })
  for (const [index, [voters, correct]] of sampleVotes.entries()) await store.recordVotes({ pollId: `poll-${index}`, voters, correct })
}
const SAMPLE_THUMBS_UP = [12, 9, 6, 14, 3, 10, 8, 11]
const sampleTrainings = SAMPLE_THUMBS_UP.map((thumbsUp, weeksAgo) => ({
  trainingAt: new Date(Date.now() - (weeksAgo + 1) * 7 * DAY_MS), season: 'winter' as const, location: 'Hall', thumbsUp, needed: 8,
  outcome: thumbsUp >= 8 ? 'held' as const : thumbsUp > 5 ? 'lowAttendance' as const : 'cancelled' as const
}))
await attendanceHistory(database).record(sampleTrainings)
// The oldest one's announcement is gone: whether you were in is not known
for (const [index, { trainingAt }] of sampleTrainings.slice(0, -1).entries()) {
  const messageId = index + 1
  await sentPosts(database).recordSent(config.telegram.teamChat, { trainingAt, post: 'announcement', messageId, sentAt: new Date(trainingAt.getTime() - DAY_MS) })
  for (const [at, { telegramId }] of PEOPLE.entries()) await sentPosts(database).recordReaction(config.telegram.teamChat, { messageId, actor: memberActor(telegramId), thumbsUp: (index + at) % 3 !== 1 })
}

const dayIn = (days: number) => new Date(Date.now() + days * DAY_MS).toLocaleDateString('en-CA')
/** A day of the month `months` ahead, so that some months always hold several tournaments. */
const dayOfMonth = (months: number, day: number) => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + months, day).toLocaleDateString('en-CA')
}
const UNKNOWN = { locationUrl: null, division: null, format: null, surface: null, level: null, teamFee: null, playerFee: null, applyBy: null, website: null, telegramGroup: null, timePlan: null, notes: null }
// The sample applicants' ids are their places in PEOPLE, counted from 1; the stranger never got in
await database.panelMember.createMany({ data: PEOPLE.slice(0, -1).map(({ telegramId, name, username }) => ({ telegramId, name, username })) })
const sampleTournaments: Array<[TournamentDetails, ApplicationStatus]> = [
  [{ ...UNKNOWN, name: 'Goose Cup', startDate: dayIn(40), endDate: dayIn(41), location: 'Göttingen', locationUrl: 'https://maps.google.com/?q=Göttingen', division: 'softMixed', format: 'fives', surface: 'indoorHall', level: 'all', teamFee: 200, playerFee: 12.5, applyBy: dayIn(5), website: 'https://example.com', telegramGroup: 'https://t.me/example', timePlan: 'https://example.com/time-plan', applicantIds: [3, 1], notes: 'At least 2 FMP on the field.\nParty on Saturday.' }, 'notApplied'],
  [{ ...UNKNOWN, name: 'Our beach tournament', startDate: dayOfMonth(4, 3), endDate: dayOfMonth(4, 4), location: 'Müggelsee', division: 'realMixed', format: 'fives', surface: 'sand', level: 'all', applicantIds: [1] }, 'confirmed'],
  [{ ...UNKNOWN, name: 'Mixed championship, weekend 1', startDate: dayOfMonth(6, 5), endDate: dayOfMonth(6, 6), location: 'TBA', division: 'realMixed', format: 'sevens', surface: 'grass', level: 'high', applicantIds: [2] }, 'waitingList'],
  [{ ...UNKNOWN, name: 'Beach camp', startDate: dayOfMonth(7, 13), endDate: dayOfMonth(7, 15), location: 'Stendal', applicantIds: [5] }, 'acceptedNotReplied'],
  [{ ...UNKNOWN, name: 'Autumn Cup', startDate: dayIn(-60), endDate: dayIn(-59), location: 'Lübeck', division: 'softMixed', format: 'fives', surface: 'indoorHall', level: 'all', applicantIds: [4, 2] }, 'confirmed'],
  [{ ...UNKNOWN, name: 'Spring Hat', startDate: dayOfMonth(4, 17), endDate: dayOfMonth(4, 18), location: 'Leipzig', division: 'softMixed', format: 'sevens', surface: 'grass', level: 'all', playerFee: 25, applicantIds: [1] }, 'applied'],
  [{ ...UNKNOWN, name: 'Canal Cup', startDate: dayOfMonth(4, 24), endDate: dayOfMonth(4, 25), location: 'Hamburg', division: 'realMixed', format: 'fives', surface: 'grass', level: 'high', applicantIds: [3] }, 'notAccepted'],
  [{ ...UNKNOWN, name: 'Lake Open', startDate: dayOfMonth(6, 12), endDate: dayOfMonth(6, 13), location: 'Potsdam', division: 'softMixed', format: 'fives', surface: 'sand', level: 'all', teamFee: 150, applyBy: dayIn(60), applicantIds: [2, 4] }, 'notApplied'],
  [{ ...UNKNOWN, name: 'Mixed championship, weekend 2', startDate: dayOfMonth(6, 19), endDate: dayOfMonth(6, 20), location: 'Kassel', division: 'realMixed', format: 'sevens', surface: 'grass', level: 'high', applicantIds: [2] }, 'waitingList'],
  [{ ...UNKNOWN, name: 'Solstice Hat', startDate: dayOfMonth(6, 26), endDate: dayOfMonth(6, 26), location: 'Berlin', applicantIds: [5] }, 'confirmed']
]
const tournamentStore = tournamentRows(database)
for (const [index, [details, status]] of sampleTournaments.entries()) {
  const id = await tournamentStore.add(details)
  await tournamentStore.setStatus(id, status)
  // The first person has answered nothing yet
  for (const [at, person] of PEOPLE.slice(1, 5).entries()) {
    const availability = (['in', 'in', 'maybe', 'out'] as const)[(at + index) % 4]
    await tournamentStore.answer(id, person, { availability, matching: at % 2 === 0 ? 'fmp' : 'mmp', note: availability === 'maybe' ? 'only Sunday' : null })
  }
  await tournamentStore.addPickup(id, { name: 'Pickup from Potsdam', availability: 'in', matching: 'mmp', note: null, addedBy: 'Trainer' })
}

const PLAIN = { cover: null, goals: [], roles: [], aliases: [], media: [], links: [] }
const LONG_WORD = 'Verteidigungsgeschwindigkeitsoptimierung'.repeat(2)
const LONG_TEXT = 'When the disc reaches the right handler, the trap is set, and everyone shifts one step towards the sideline. '
// A usual one, a bare one, and one at every limit, to see that the page holds
const sampleTactics: TacticDetails[] = [
  {
    ...PLAIN, title: 'Force-right Zone', side: 'defence', modes: ['indoor'], summary: 'Push the disc to the right sideline and trap it there.',
    description: 'Mark and Pressure Mark force the disc hard to the right. Each time it swings, they rotate.\n\nAgainst a box offence\nThe wings cover box left and box right.',
    goals: ['Trap the handler on the right sideline', 'Make the offence throw overheads'],
    roles: [{ name: 'Mark', job: 'Forces hard to the right.' }, { name: 'Pressure Mark', job: 'Takes over the mark when the disc moves right.' }, { name: 'Loose Wing', job: 'Poaches the overheads to the iso.' }, { name: 'Pressure Wing', job: 'Closes the space in front on the right.' }, { name: 'Deep', job: 'Covers the deep throw.' }],
    links: [{ label: 'WFDF rules', url: 'https://rules.wfdf.org' }]
  },
  { ...PLAIN, title: 'Stack', side: 'offence', modes: ['outdoor'], summary: 'Line up.', description: 'Cut from the back.' },
  {
    title: `${LONG_WORD} at the limit`, side: 'offence', modes: ['indoor', 'outdoor'], cover: null, summary: `${LONG_WORD} in one line`, description: `${LONG_TEXT.repeat(20)}\n\n${LONG_WORD.repeat(3)}\n\n${LONG_TEXT.repeat(20)}`,
    goals: Array.from({ length: 20 }, (_, index) => `Goal ${index + 1}: ${LONG_TEXT.slice(0, 80)}`),
    roles: Array.from({ length: 20 }, (_, index) => ({ name: index === 0 ? LONG_WORD : `Role ${index + 1}`, job: LONG_TEXT.repeat(1 + index % 4) })),
    aliases: Array.from({ length: 20 }, (_, index) => `Other name ${index + 1}`), media: [],
    links: Array.from({ length: 20 }, (_, index) => ({ label: index === 0 ? LONG_WORD : `Link ${index + 1}`, url: 'https://example.com' }))
  }
]
for (const details of sampleTactics) await tacticRows(database).add(details)

await buildApp(config, { bot, ollama: null, database }, APP_PORT, 'demo')
  .start(error => { console.error('Polling stopped', error) })

const pickerFor = (to: string) => `<!doctype html><meta charset="utf-8"><title>Demo login</title><body style="font:16px system-ui;margin:3rem"><h1>Log in as</h1><ul>${
  PEOPLE.map(({ telegramId, name, chats }) => `<li style="margin:.5rem 0"><a href="/auth/as/${telegramId}?to=${encodeURIComponent(to)}">${name}</a> (${chats.map(chat => CHAT_NAMES.get(chat)).join(', ') || 'in no chat'})</li>`).join('')
}<li style="margin:.5rem 0"><a href="/auth/guest?key=${GUEST_KEY}">Visitor</a> (the guest link)</li></ul>`

const signIn = async ({ telegramId, name, username }: Person, to: string, res: ServerResponse) => {
  const now = new Date()
  const id = await sessions(database).create({ telegramId, name, username, expiresAt: new Date(now.getTime() + SESSION_TTL_MS) }, now)
  res.writeHead(302, { 'Location': to, 'Set-Cookie': `dot_session=${id}; Path=/; HttpOnly; SameSite=Lax` }).end()
}

// On this machine only: anyone who reaches it is anyone they want
createServer((req, res) => {
  const [path, query] = (req.url ?? '').split('?')
  const to = new URLSearchParams(query).get('to') ?? '/'
  if (path === '/auth/login') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(pickerFor(to))
    return
  }
  const person = PEOPLE.find(({ telegramId }) => path === `/auth/as/${telegramId}`)
  if (person) {
    void signIn(person, to, res)
    return
  }
  req.pipe(request({ port: APP_PORT, path: req.url, method: req.method, headers: req.headers }, answer => {
    // Plain http here, where a browser refuses a Secure cookie
    res.writeHead(answer.statusCode ?? 502, { ...answer.headers, 'set-cookie': (answer.headers['set-cookie'] ?? []).map(cookie => cookie.replace('; Secure', '')) })
    answer.pipe(res)
  }))
}).listen(PORT, '127.0.0.1', () => { console.log(`\nPanel: ${PANEL_URL} (Ctrl+C to stop)\n`) })
