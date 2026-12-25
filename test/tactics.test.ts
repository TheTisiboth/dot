import '#test/helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type ORPCError, call } from '@orpc/server'
import { PICTURE_TYPES, VIDEO_TYPES } from '#adapters/api/contract'
import { fileRoutes } from '#adapters/api/files'
import { tacticProcedures } from '#adapters/api/tactics'
import { auditLog } from '#adapters/db/auditLog'
import { tacticRows } from '#adapters/db/tactics'
import { tacticFiles } from '#adapters/files/tacticFiles'
import { type Authentication } from '#panel/application/access'
import { type PanelUser } from '#panel/domain/access'
import { DAY_MS } from '#shared/time'
import { POST_INTERVAL_MS, tactics } from '#tactic/application/tactics'
import { migratedDatabase } from '#test/helpers/database'

const LEO: PanelUser = { telegramId: '11', name: 'Leo', role: 'user' }
const TRAINER: PanelUser = { telegramId: '13', name: 'Sam', role: 'trainer' }
const GUEST: PanelUser = { telegramId: 'guest', name: 'Visitor', role: 'guest' }
const as = (user: PanelUser) => ({ context: { authentication: { user } } })
const refusedWith = (why: RegExp) => (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && why.test(error.message)
const invalid = (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST'

const MAX_BYTES = 10
const ZONE = {
  title: 'Force-right Zone', side: 'defence' as const, modes: ['indoor' as const], summary: 'Trap them on the right', description: 'Force right.\n\nAgainst a box: the same.',
  goals: ['Trap', ' ', ' Overheads '], roles: [{ name: 'Mark', job: 'Forces' }], aliases: [''], media: [], links: [{ label: 'Video', url: 'https://example.com' }]
}

const build = async ({ topic = true } = {}) => {
  const database = await migratedDatabase()
  const dir = join(await mkdtemp(join(tmpdir(), 'tactics-')), 'uploads')
  const files = tacticFiles(dir, MAX_BYTES)
  /** The topic: each message's text, by id, and the ids pinned. */
  const posts = new Map<number, string>()
  const pins = new Set<number>()
  const reports: string[] = []
  const refuses = { post: false, pin: false }
  const settings = { postsEnabled: true }
  const useCasesWith = (withTopic: boolean) => tactics({
    store: tacticRows(database), files, record: auditLog(database), panelUrl: new URL('https://panel.example'), report: async text => { reports.push(text) }, settings: () => settings,
    chat: withTopic
      ? {
          post: async html => { if (refuses.post) throw new Error('topic closed'); posts.set(posts.size + 1, html); return posts.size },
          edit: async (id, html) => { posts.set(id, html) },
          pin: async id => { if (refuses.pin) throw new Error('no right to pin'); pins.add(id) },
          unpin: async id => { pins.delete(id) }
        }
      : undefined
  })
  const useCases = useCasesWith(topic)
  let caller: Authentication = { user: LEO }
  const callAs = (next: Authentication) => { caller = next }
  const routes = fileRoutes({ files, isPublic: useCases.isCover, callerOf: async () => caller, refuseElsewhere: c => c.req.header('origin') === 'https://evil.example' ? c.text('no', 403) : undefined })
  const upload = async (body: string, type = 'image/png', headers = {}) => await routes.request('/', { method: 'POST', body, headers: { 'content-type': type, ...headers } })
  const uploaded = async (body = 'pixels', type?: string) => await (await upload(body, type)).text()
  const kept = () => readdir(dir).catch(() => [])
  return { posts, pins, reports, refuses, settings, useCasesWith, router: tacticProcedures({ tactics: useCases }), useCases, dir, routes, callAs, upload, uploaded, kept, audited: () => database.auditEntry.findMany({ orderBy: { id: 'asc' } }) }
}

afterEach(() => { mock.restoreAll() })

test('a member adds a tactic with its files, everyone reads it back, a guest too, blank lines left out', async () => {
  const { router, uploaded, audited } = await build()
  const cover = await uploaded()
  const media = [{ file: await uploaded('film', 'video/mp4'), caption: 'Walkthrough' }]

  const { id } = await call(router.addTactic, { ...ZONE, cover, media }, as(LEO))

  const [tactic] = await call(router.tactics, undefined, as(GUEST))
  assert.deepEqual(tactic, { id, version: 1, details: { ...ZONE, cover, media, goals: ['Trap', 'Overheads'], aliases: [] } })
  assert.deepEqual((await audited()).map(({ action, name }) => [action, name]), [['addTactic', 'Leo']])
})

/** Runs the daily check to its end, without its waits between posts. */
const showMissing = async (useCases: ReturnType<typeof tactics>) => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let running = true
  const done = useCases.showMissing().finally(() => { running = false })
  while (running) {
    await new Promise(resolve => { setImmediate(resolve) })
    mock.timers.tick(POST_INTERVAL_MS)
  }
  await done
  mock.timers.reset()
}

test('a new tactic is posted in its topic with a link to its page, and pinned', async () => {
  const { router, posts, pins } = await build()

  const { id, teamTold } = await call(router.addTactic, { ...ZONE, title: 'Zone <3' }, as(LEO))

  assert.equal(teamTold, 'told')
  assert.ok(posts.size === 1 && pins.has(1))
  assert.ok(posts.get(1)?.includes(`href="https://panel.example/tactics/${id}"`))
  assert.ok(posts.get(1)?.includes('Zone &lt;3'))
})

test('the post of a tactic follows its title, and is unpinned and says so once it is deleted', async () => {
  const { router, posts, pins } = await build()
  const { id } = await call(router.addTactic, ZONE, as(LEO))

  await call(router.updateTactic, { id, baseVersion: 1, details: { ...ZONE, title: 'Trap <3' } }, as(LEO))
  assert.ok(posts.size === 1 && posts.get(1)?.includes('Trap &lt;3') && pins.has(1))

  await call(router.deleteTactic, { id }, as(TRAINER))
  assert.equal(pins.size, 0)
  assert.match(posts.get(1) ?? '', /Trap &lt;3.*deleted/)
  assert.doesNotMatch(posts.get(1) ?? '', /href/)
})

test('without a topic no tactic is posted; once it is set, those already there are, oldest first, once each', async () => {
  const { router, posts, pins, useCasesWith } = await build({ topic: false })
  const { teamTold } = await call(router.addTactic, ZONE, as(LEO))
  await call(router.addTactic, { ...ZONE, title: 'A stack' }, as(LEO))
  assert.equal(teamTold, 'notTold')
  assert.equal(posts.size, 0)

  const withTopic = useCasesWith(true)
  await showMissing(withTopic)
  await showMissing(withTopic)

  assert.equal(posts.size, 2)
  assert.ok(posts.get(1)?.includes(ZONE.title) && posts.get(2)?.includes('A stack'))
  assert.deepEqual([...pins], [1, 2])
})

test('with the posts off a new tactic is not posted, nor once they are back on; the next one is', async () => {
  const { router, useCases, posts, settings } = await build()
  settings.postsEnabled = false
  assert.equal((await call(router.addTactic, ZONE, as(LEO))).teamTold, 'notTold')
  await showMissing(useCases)

  settings.postsEnabled = true
  await showMissing(useCases)
  assert.equal(posts.size, 0)

  await call(router.addTactic, { ...ZONE, title: 'A stack' }, as(LEO))
  assert.deepEqual([...posts.values()].map(html => html.includes('A stack')), [true])
})

test('a tactic that could not be posted is saved, says so, the operators hear of it, and the daily check posts it', async () => {
  mock.method(console, 'error', () => {})
  const { router, useCases, posts, pins, refuses, reports } = await build()
  refuses.post = true

  const { teamTold } = await call(router.addTactic, ZONE, as(LEO))
  assert.equal(teamTold, 'failed')
  assert.equal((await call(router.tactics, undefined, as(LEO))).length, 1)
  assert.ok(reports.length === 1 && reports[0].includes(ZONE.title))

  await showMissing(useCases)
  assert.equal(reports.length, 2)

  refuses.post = false
  await showMissing(useCases)
  assert.ok(posts.size === 1 && pins.has(1))
  assert.equal(reports.length, 2)
})

test('a post the bot could not pin is told to the operators, and pinned by the daily check, not posted again', async () => {
  mock.method(console, 'error', () => {})
  const { router, useCases, posts, pins, refuses, reports } = await build()
  refuses.pin = true

  assert.equal((await call(router.addTactic, ZONE, as(LEO))).teamTold, 'told')
  await showMissing(useCases)
  assert.equal(reports.length, 2)

  refuses.pin = false
  await showMissing(useCases)
  assert.ok(posts.size === 1 && pins.has(1))
})

test('a cover is served to anyone, for the card of its link, until it is one no more; the other files never', async () => {
  const { router, routes, uploaded, callAs } = await build()
  const [cover, other] = [await uploaded(), await uploaded()]
  const { id } = await call(router.addTactic, { ...ZONE, cover, media: [{ file: other, caption: '' }] }, as(LEO))
  callAs({ refused: 'unauthenticated' })
  const statusOf = async (file: string) => (await routes.request(`/${file}`)).status

  assert.deepEqual([await statusOf(cover), await statusOf(other)], [200, 401])
  await call(router.updateTactic, { id, baseVersion: 1, details: ZONE }, as(LEO))
  assert.equal(await statusOf(cover), 401)
})

test('an edit made on an older version is refused, and changes nothing', async () => {
  const { router } = await build()
  const { id } = await call(router.addTactic, ZONE, as(LEO))
  await call(router.updateTactic, { id, baseVersion: 1, details: { ...ZONE, title: 'Trap Zone' } }, as(TRAINER))

  await assert.rejects(call(router.updateTactic, { id, baseVersion: 1, details: ZONE }, as(LEO)), refusedWith(/someone edited/))

  const [{ details, version }] = await call(router.tactics, undefined, as(LEO))
  assert.deepEqual([details.title, version], ['Trap Zone', 2])
})

test('a tactic is refused with a file that is not there, or a name that is none of an upload', async () => {
  const { router, uploaded } = await build()
  const gone = '00000000-0000-0000-0000-000000000000.png'

  await assert.rejects(call(router.addTactic, { ...ZONE, cover: gone }, as(LEO)), refusedWith(/no longer there/))
  await assert.rejects(call(router.addTactic, { ...ZONE, media: [{ file: '../dot.db', caption: '' }] }, as(LEO)), invalid)
  await assert.rejects(call(router.addTactic, { ...ZONE, cover: await uploaded('film', 'video/mp4') }, as(LEO)), invalid)
  await assert.rejects(call(router.addTactic, { ...ZONE, links: [{ label: 'x', url: 'javascript:alert(1)' }] }, as(LEO)), invalid)
  await assert.rejects(call(router.addTactic, { ...ZONE, modes: [] }, as(LEO)), invalid)
  assert.deepEqual(await call(router.tactics, undefined, as(LEO)), [])
})

test('a trainer deletes a tactic, once', async () => {
  const { router, audited } = await build()
  const { id } = await call(router.addTactic, ZONE, as(LEO))

  await call(router.deleteTactic, { id }, as(TRAINER))

  assert.deepEqual(await call(router.tactics, undefined, as(LEO)), [])
  assert.equal((await audited()).at(-1)?.action, 'deleteTactic')
  await assert.rejects(call(router.deleteTactic, { id }, as(TRAINER)), refusedWith(/no longer there/))
})

test('an upload is served back as its type, whole or in the parts a player asks for, never as a page', async () => {
  const { routes, uploaded } = await build()
  const name = await uploaded('0123456789', 'video/mp4')

  const whole = await routes.request(`/${name}`)
  assert.equal(await whole.text(), '0123456789')
  assert.equal(whole.headers.get('content-type'), 'video/mp4')
  assert.equal(whole.headers.get('x-content-type-options'), 'nosniff')
  assert.match(whole.headers.get('cache-control') ?? '', /private/)

  const part = await routes.request(`/${name}`, { headers: { range: 'bytes=2-4' } })
  assert.deepEqual([part.status, await part.text(), part.headers.get('content-range')], [206, '234', 'bytes 2-4/10'])
})

test('every type the form offers is kept, served as itself, and saved with the tactic, a picture as the cover too', async () => {
  const { router, routes, uploaded } = await build()

  for (const type of [...PICTURE_TYPES, ...VIDEO_TYPES]) {
    const file = await uploaded('bytes', type)
    assert.equal((await routes.request(`/${file}`)).headers.get('content-type'), type)
    await call(router.addTactic, { ...ZONE, media: [{ file, caption: '' }], ...(type.startsWith('image/') && { cover: file }) }, as(LEO))
  }
})

test('an upload of another type, or too big, is refused with why, and leaves no file', async () => {
  const { upload, kept } = await build()

  for (const type of ['text/html', 'image/svg+xml', '']) assert.equal((await upload('<script>', type)).status, 415, type)
  const tooBig = await upload('x'.repeat(MAX_BYTES + 1))

  assert.equal(tooBig.status, 413)
  assert.match(await tooBig.text(), /too big/)
  assert.deepEqual(await kept(), [])
})

test('only the team uploads, from the panel; only whoever is signed in sees a file, a guest included', async () => {
  const { routes, callAs, upload, uploaded, kept } = await build()
  const name = await uploaded()

  assert.equal((await upload('x', 'image/png', { origin: 'https://evil.example' })).status, 403)
  callAs({ user: GUEST })
  assert.equal((await upload('x')).status, 403)
  assert.equal((await routes.request(`/${name}`)).status, 200)
  callAs({ refused: 'unauthenticated' })
  assert.equal((await upload('x')).status, 401)
  assert.equal((await routes.request(`/${name}`)).status, 401)
  assert.equal((await kept()).length, 1)
})

test('a name that is no upload is not found, whatever it points to', async () => {
  const { routes, uploaded } = await build()
  await uploaded()

  for (const path of ['/..%2Fdot.db', '/00000000-0000-0000-0000-000000000000.png', '/dot.db', '/']) assert.equal((await routes.request(path)).status, 404, path)
})

test('the clean-up deletes the files no tactic shows, but not those just uploaded, whose form may still be open', async () => {
  mock.method(console, 'log', () => {})
  const { router, useCases, dir, uploaded, kept } = await build()
  const now = new Date()
  await useCases.removeUnusedFiles(now)
  const [shown, abandoned, recent] = [await uploaded(), await uploaded(), await uploaded()]
  await call(router.addTactic, { ...ZONE, media: [{ file: shown, caption: '' }] }, as(LEO))
  const old = new Date(now.getTime() - 2 * DAY_MS)
  for (const file of [shown, abandoned]) await utimes(join(dir, file), old, old)

  await useCases.removeUnusedFiles(now)

  assert.deepEqual((await kept()).sort(), [shown, recent].sort())
})
