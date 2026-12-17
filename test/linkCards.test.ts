import './helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { linkCards } from '#adapters/http/linkCards'
import { staticFiles } from '#adapters/http/staticFiles'
import { auditLog } from '#adapters/db/auditLog'
import { quizPosts } from '#adapters/db/quizPosts'
import { sessions } from '#adapters/db/sessions'
import { tournamentRows } from '#adapters/db/tournaments'
import { quizCatalog } from '#quiz/application/catalog'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { tournaments } from '#tournament/application/tournaments'
import { type TournamentDetails } from '#tournament/domain/tournament'
import { makeFakeQuizBank, makeFakeQuizFlags } from './fakes/rulesQuiz'
import { migratedDatabase } from './helpers/database'

const PAGE = '<html><head><title>dot</title></head><body></body></html>'
const PANEL_URL = new URL('https://panel.example')
const NOW = new Date(2027, 2, 1)
const LEO = { telegramId: '11', name: 'Leo Secret' }
const CUP: TournamentDetails = {
  name: 'Goose Cup', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Göttingen', locationUrl: 'https://maps.example/secret-hall', division: 'realMixed', format: 'fives', surface: 'indoorHall', level: null,
  teamFee: '1400 PLN', playerFee: '15 EUR', applyBy: '2027-05-31', website: 'https://cup.example', telegramGroup: 'https://t.me/+secret', timePlan: 'https://cup.example/secret-plan', applicantIds: [1], notes: 'Kim is injured'
}

/** The page as Telegram gets it, without any login. */
const build = async (details: Partial<TournamentDetails> = {}) => {
  const database = await migratedDatabase()
  await sessions(database).create({ ...LEO, username: 'leo_secret', expiresAt: NOW }, NOW)
  const useCases = tournaments({ store: tournamentRows(database), record: auditLog(database), post: undefined, report: async () => {}, panelUrl: PANEL_URL })
  const added = await useCases.add({ ...CUP, ...details }, false, LEO, NOW)
  assert.ok('id' in added)
  await useCases.answer(added.id, { availability: 'in', matching: 'mmp', note: 'only Sunday' }, LEO)
  const catalog = quizCatalog({ bank: makeFakeQuizBank(QUIZ_QUESTIONS), store: quizPosts(database), flags: makeFakeQuizFlags(), chat: undefined })
  const root = await mkdtemp(join(tmpdir(), 'cards-'))
  await writeFile(join(root, 'index.html'), PAGE)

  const open = async (path: string, tournament = useCases.card) => {
    const serve = staticFiles(root, linkCards({ tournament, question: catalog.card, panelUrl: PANEL_URL }))
    const server = createServer((req, res) => { void serve(req, res, req.url ?? '') }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      return await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`)).text()
    } finally { server.close() }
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

  assert.doesNotMatch(page, /secret|Kim|Sunday|joining|FMP|MMP|applied|May 31|1400|15 EUR|t\.me/i)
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

  for (const path of ['/', '/tournaments', '/tournaments/99', '/tournaments/new', '/tournaments/edit/1', '/tournaments/99999999999999999999', '/quiz/nope', '/quiz/edit/ann_01', '/%E0%A4%A']) {
    assert.equal(await open(path), PAGE, path)
  }
  assert.equal(errors.mock.callCount(), 0)

  assert.equal(await open(`/tournaments/${id}`, async () => { throw new Error('database is locked') }), PAGE)
  assert.equal(errors.mock.callCount() > 0, true)
})
