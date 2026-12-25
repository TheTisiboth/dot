import '#test/helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { linkCards } from '#adapters/http/linkCards'
import { staticFiles } from '#adapters/http/staticFiles'
import { auditLog } from '#adapters/db/auditLog'
import { quizPosts } from '#adapters/db/quizPosts'
import { sessions } from '#adapters/db/sessions'
import { tacticRows } from '#adapters/db/tactics'
import { tactics } from '#tactic/application/tactics'
import { tournamentRows } from '#adapters/db/tournaments'
import { quizCatalog } from '#quiz/application/catalog'
import { QUIZ_QUESTIONS } from '#quiz/data/index'
import { tournaments } from '#tournament/application/tournaments'
import { type TournamentDetails } from '#tournament/domain/tournament'
import { makeFakeQuizBank, makeFakeQuizFlags } from '#test/fakes/rulesQuiz'
import { testConfig } from '#test/fixtures/config'
import { migratedDatabase } from '#test/helpers/database'

const PAGE = '<html><head><title>dot</title></head><body></body></html>'
const PANEL_URL = new URL('https://panel.example')
const NOW = new Date(2027, 2, 1)
const LEO = { telegramId: '11', name: 'Leo Secret' }
const CUP: TournamentDetails = {
  name: 'Goose Cup', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Göttingen', locationUrl: 'https://maps.example/secret-hall', division: 'realMixed', format: 'fives', surface: 'indoorHall', level: null,
  teamFee: 1400, playerFee: 17.25, applyBy: '2027-05-31', website: 'https://cup.example', telegramGroup: 'https://t.me/+secret', timePlan: 'https://cup.example/secret-plan', applicantIds: [1], notes: 'Kim is injured'
}

/** The page as Telegram gets it, without any login. */
const build = async (details: Partial<TournamentDetails> = {}) => {
  const database = await migratedDatabase()
  await sessions(database).create({ ...LEO, username: 'leo_secret', expiresAt: NOW }, NOW)
  const useCases = tournaments({ store: tournamentRows(database), record: auditLog(database), chat: undefined, settings: () => testConfig().team.tournaments, report: async () => {}, panelUrl: PANEL_URL })
  const added = await useCases.add({ ...CUP, ...details }, false, LEO, NOW)
  assert.ok('id' in added)
  await useCases.answer(added.id, { availability: 'in', matching: 'mmp', note: 'only Sunday' }, LEO)
  const catalog = quizCatalog({ bank: makeFakeQuizBank(QUIZ_QUESTIONS), store: quizPosts(database), flags: makeFakeQuizFlags(), chat: undefined })
  const library = tactics({ store: tacticRows(database), files: { have: async () => true, removeUnused: async () => 0 }, record: auditLog(database), chat: undefined, settings: () => testConfig().team.tactics, report: async () => {}, panelUrl: PANEL_URL })
  await library.add({ title: 'Force-right Zone', side: 'defence', modes: ['indoor'], summary: 'Push them to the sideline', description: 'Secret plan', cover: 'zone.png', goals: ['Secret goal'], roles: [{ name: 'Secret role', job: 'Trap' }], aliases: ['Secret name'], media: [{ file: 'secret.mp4', caption: 'Secret' }], links: [{ label: 'Secret', url: 'https://secret.example' }] }, LEO, NOW)
  const root = await mkdtemp(join(tmpdir(), 'cards-'))
  await writeFile(join(root, 'index.html'), PAGE)

  const open = async (path: string, tournament = useCases.card) => {
    const files = staticFiles(root, linkCards({ tournament, tactic: library.card, question: catalog.card, panelUrl: PANEL_URL }))
    return await (await files.request(path)).text()
  }
  return { open, id: added.id }
}

const contentOf = (page: string, property: string) => new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(page)?.[1]

afterEach(() => { mock.restoreAll() })

test('a tournament link shows its name, dates, place and format, in the page\'s head', async () => {
  const { open, id } = await build()

  const page = await open(`/tournaments/${id}`)

  assert.equal(contentOf(page, 'og:title'), 'Goose Cup')
  assert.match(contentOf(page, 'og:description') ?? '', /Jul 3.*Jul 4, 2027[^]*Göttingen[^]*5v5/)
  assert.ok(page.indexOf('og:title') < page.indexOf('</head>'))
})

test('a tournament link tells nobody who applies or plays, how many, the status, the deadline, the fees, the notes or any of its links', async () => {
  const { open, id } = await build()

  const page = await open(`/tournaments/${id}`)

  assert.doesNotMatch(page, /secret|Kim|Sunday|joining|FMP|MMP|applied|May 31|1400|17\.25|t\.me/i)
})

test('a tactic link shows its title, side, mode, summary and cover, nothing else of how the team plays it', async () => {
  const { open } = await build()

  const page = await open('/tactics/1')

  assert.equal(contentOf(page, 'og:title'), 'Force-right Zone')
  assert.match(contentOf(page, 'og:description') ?? '', /defence.*indoor[^]*Push them to the sideline/i)
  assert.equal(contentOf(page, 'og:image'), 'https://panel.example/files/zone.png')
  assert.doesNotMatch(page, /secret|trap/i)
})

test('a quiz link shows the question and its photo, never an option nor the photo that is the answer', async () => {
  const { open } = await build()
  const shown = QUIZ_QUESTIONS.find(({ image }) => image)
  const answeredByPhoto = QUIZ_QUESTIONS.find(({ answerImage }) => answerImage)
  assert.ok(shown?.image && answeredByPhoto?.answerImage)

  const page = await open(`/quiz/${shown.id}`)
  assert.equal(contentOf(page, 'og:description'), shown.question)
  assert.equal(contentOf(page, 'og:image'), `https://panel.example/${shown.image.replace('assets/', '')}`)
  for (const option of [shown.answer, ...shown.wrong]) assert.ok(!page.replace(/<meta property="og:image"[^>]*>/, '').includes(option), option)

  const other = await open(`/quiz/${answeredByPhoto.id}`)
  assert.equal(contentOf(other, 'og:image'), undefined)
  assert.ok(!other.includes(answeredByPhoto.answer))
})

test('what someone typed in a name stays text: no tag of its own, no replacement pattern', async () => {
  const { open, id } = await build({ name: '"><script>alert(1)</script> $& $\'' })

  const page = await open(`/tournaments/${id}`)

  assert.doesNotMatch(page, /<script>/)
  assert.equal(contentOf(page, 'og:title'), '&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; $\'')
})

test('a page without a card, or whose lookup fails, goes out as it is', async () => {
  const errors = mock.method(console, 'error', () => {})
  const { open, id } = await build()

  for (const path of ['/', '/tournaments', '/tournaments/99', '/tournaments/new', '/tournaments/edit/1', '/tournaments/99999999999999999999', '/tactics', '/tactics/99', '/tactics/edit/1', '/quiz/nope', '/quiz/edit/ann_01', '/%E0%A4%A']) {
    assert.equal(await open(path), PAGE, path)
  }
  assert.equal(errors.mock.callCount(), 0)

  assert.equal(await open(`/tournaments/${id}`, async () => { throw new Error('database is locked') }), PAGE)
  assert.equal(errors.mock.callCount() > 0, true)
})
