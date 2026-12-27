import './helpers/testEnv'
import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { type AddressInfo } from 'node:net'
import { GrammyError } from 'grammy'
import { startHealthServer, type HealthDependencies } from '#adapters/http/server'
import { panelRoutes } from '#adapters/api/http'
import { sessions } from '#adapters/db/sessions'
import { chatMembership } from '#adapters/telegram/membership'
import { miniAppLaunch } from '#adapters/telegram/miniApp'
import { panelAccess } from '#panel/application/access'
import { type IdentityProvider } from '#panel/ports'
import { migratedDatabase } from './helpers/database'
import { signedLaunch } from './helpers/miniApp'
import { testConfig } from './fixtures/config'

const CHATS = { admin: '-200', trainer: '-300', user: '-100' }
const OWNER = '1'
const ADMIN = '2'
const STRANGER = '3'
const TRAINER = '4'
const PLAYER = '5'
const PANEL = 'https://panel.example/'
const GUEST_KEY = 'k'.repeat(32)
const PICTURE = 'https://cdn.example/admin.jpg'
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS
const BOT_TOKEN = '123:mini-app-test-token'
const BOT_USERNAME = 'dot_bot'

// The provider stand-in: the code names the user, the state must be the one start gave
const provider: IdentityProvider = {
  start: async () => ({ url: new URL('https://oauth.example/auth?state=s1'), check: { state: 's1', codeVerifier: 'v1' } }),
  finish: async (callbackUrl, { state }) => {
    if (callbackUrl.searchParams.get('state') !== state) throw new Error('state mismatch')
    const telegramId = callbackUrl.searchParams.get('code') ?? ''
    return { telegramId, name: `User ${telegramId}`, ...(telegramId === ADMIN && { picture: PICTURE }) }
  }
}

const unused = async () => { throw new Error('not probed here') }
// me needs none of them
const apiDeps = {
  config: testConfig(), settings: () => testConfig().team, status: unused, stateOf: () => 'regular' as const, trainingsAhead: () => [], trainingsOfMonth: unused, attendance: { announcementSent: unused, liveCount: unused }, announceOnce: unused,
  overrides: { cancel: unused, move: unused, undo: unused }, extras: { usualOn: () => { throw new Error('not read here') }, add: unused }, audit: unused, settingsStore: { current: () => testConfig().team }, updateSettings: unused, hasJoined: async () => false, attendanceYear: unused, quizCatalog: { list: unused, question: unused, latest: unused, progress: unused, card: unused }, quizEdits: { submit: unused, approve: unused, reject: unused, requests: unused, stored: unused }, removeFlag: unused, rulesQuiz: { answerDue: () => undefined }, nextTraining: { mode: () => 'outdoor' as const },
  dependencies: unused, startedAt: new Date(), version: '0.0.0',
  tournaments: { members: unused, events: unused, all: unused, add: unused, update: unused, setStatus: unused, remove: unused, answer: unused, addPickup: unused, removePickup: unused, remindOfDeadlines: unused, card: unused, answerFromChat: unused, catchUpLivePosts: unused, checkPins: unused },
  tactics: { isCover: unused, all: unused, add: unused, update: unused, remove: unused }, tacticFiles: { dir: '', save: unused, have: unused, removeUnused: unused }
}

const start = async ({ guestKey }: { guestKey?: string } = { guestKey: GUEST_KEY }) => {
  const members: Record<string, Set<string>> = { [CHATS.admin]: new Set([ADMIN]), [CHATS.trainer]: new Set([ADMIN, TRAINER]), [CHATS.user]: new Set([ADMIN, TRAINER, PLAYER]) }
  // What Telegram refuses to say of a chat, by chat id
  const refusals = new Map<string, string>()
  const api = {
    getChatMember: async (chat: string, userId: number) => {
      const description = refusals.get(chat)
      if (description !== undefined) throw new GrammyError(description, { ok: false, error_code: 400, description }, 'getChatMember', {})
      return { status: members[chat]?.has(String(userId)) ? 'member' : 'left' }
    }
  }
  // The library boundary: the stand-in answers the one Bot API call membership makes
  const access = panelAccess({ provider, miniApp: miniAppLaunch(BOT_TOKEN), sessions: sessions(await migratedDatabase()), isChatMember: chatMembership(api as never), roleChats: CHATS, ownerTelegramId: OWNER, guestKey })
  const dependencies = { api: { getMe: unused, getChatMember: unused }, teamChatId: '-100', reader: { isConnected: () => true }, llm: { enabled: () => false, ping: unused }, database: { ping: async () => {} } } as unknown as HealthDependencies
  const server = startHealthServer(dependencies, 0, 50, panelRoutes(access, new URL(PANEL), () => BOT_USERNAME, apiDeps), '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const cookieOf = (response: Response, name: string) => response.headers.getSetCookie().find(cookie => cookie.startsWith(`${name}=`))?.split(';')[0]
  const login = async (telegramId: string, { state = 's1', query = '' } = {}) => {
    const started = await fetch(`${base}/auth/login${query}`, { redirect: 'manual' })
    const loginCookie = cookieOf(started, 'dot_login') ?? ''
    return await fetch(`${base}/auth/callback?code=${telegramId}&state=${state}`, { redirect: 'manual', headers: { cookie: loginCookie } })
  }
  const sessionOf = async (telegramId: string) => cookieOf(await login(telegramId), 'dot_session') ?? ''
  // What the panel posts once Telegram opened it as the bot's Mini App
  const launch = (initData: string, origin = new URL(PANEL).origin) => fetch(`${base}/auth/telegram-app`, { method: 'POST', headers: { origin }, body: initData })
  const openGuestLink = (key: string) => fetch(`${base}/auth/guest?key=${key}`, { redirect: 'manual' })
  const guestCookie = async () => cookieOf(await openGuestLink(GUEST_KEY), 'dot_guest') ?? ''
  const post = (procedure: string, cookie?: string) => fetch(`${base}/rpc/${procedure}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: '{}' })
  const me = (cookie?: string) => post('me', cookie)
  const roleOf = async (cookie: string) => ((await (await me(cookie)).json()) as { json: { role?: string } }).json.role
  return { server, base, members, refusals, login, sessionOf, launch, openGuestLink, guestCookie, post, me, roleOf, cookieOf }
}

afterEach(() => { mock.restoreAll(); mock.timers.reset() })

test('a login sets a session cookie, and me answers who it is, with the role, and the photo when Telegram shares one', async () => {
  mock.method(console, 'log', () => {})
  const { server, me, sessionOf } = await start()
  try {
    const admin = await me(await sessionOf(ADMIN))
    assert.equal(admin.status, 200)
    const { permissions, ...who } = ((await admin.json()) as { json: { permissions: string[] } }).json
    assert.deepEqual(who, { telegramId: ADMIN, name: `User ${ADMIN}`, picture: PICTURE, role: 'admin' })
    assert.ok(permissions.includes('editBotSettings'))

    const player = await (await me(await sessionOf(PLAYER))).json() as { json: object }
    assert.equal('picture' in player.json, false)
  } finally { server.close() }
})

test('the role is the highest one the chats give; the owner is an admin in none of them', async () => {
  mock.method(console, 'log', () => {})
  const { server, sessionOf, roleOf } = await start()
  try {
    assert.equal(await roleOf(await sessionOf(PLAYER)), 'user')
    assert.equal(await roleOf(await sessionOf(TRAINER)), 'trainer')
    assert.equal(await roleOf(await sessionOf(ADMIN)), 'admin')
    assert.equal(await roleOf(await sessionOf(OWNER)), 'admin')
  } finally { server.close() }
})

test('over HTTP, a call above the role is 403, and a link cannot make one: GET is refused', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, sessionOf, post } = await start()
  try {
    assert.equal((await post('botSettings', await sessionOf(TRAINER))).status, 403)
    const admin = await sessionOf(ADMIN)
    assert.equal((await post('botSettings', admin)).status, 200)
    assert.equal((await fetch(`${base}/rpc/botSettings`, { headers: { cookie: admin } })).status, 405)
  } finally { server.close() }
})

test('a call from a page on another origin is refused, even with a live session; one from the panel is answered', async () => {
  const { server, base, sessionOf } = await start()
  const warnings = mock.method(console, 'warn', () => {})
  try {
    const admin = await sessionOf(ADMIN)
    const from = (origin: string) => fetch(`${base}/rpc/me`, { method: 'POST', headers: { 'content-type': 'application/json', 'cookie': admin, origin }, body: '{}' })
    for (const origin of ['https://other.panel.example', 'http://panel.example', 'null']) assert.equal((await from(origin)).status, 403, origin)
    assert.equal(warnings.mock.callCount(), 3)
    assert.equal((await from(new URL(PANEL).origin)).status, 200)
  } finally { server.close() }
})

test('when Telegram cannot look into a chat, the call fails: nobody silently gets a lower role', async () => {
  mock.method(console, 'log', () => {})
  mock.method(console, 'error', () => {})
  const { server, me, refusals, sessionOf, roleOf } = await start()
  try {
    mock.timers.enable({ apis: ['Date'], now: Date.now() })
    const session = await sessionOf(TRAINER)
    mock.timers.tick(5 * MINUTE_MS)
    for (const description of ['Bad Request: chat not found', 'Bad Request: member list is inaccessible']) {
      refusals.set(CHATS.trainer, description)
      assert.equal((await me(session)).status, 500)
    }

    refusals.set(CHATS.trainer, 'Bad Request: user not found')
    assert.equal(await roleOf(session), 'user')
  } finally { server.close() }
})

test('the login page sends the browser to Telegram, then back to the panel', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, login } = await start()
  try {
    const started = await fetch(`${base}/auth/login`, { redirect: 'manual' })
    assert.equal(started.status, 302)
    assert.equal(new URL(started.headers.get('location') ?? '').host, 'oauth.example')

    const callback = await login(ADMIN)
    assert.equal(callback.status, 302)
    assert.equal(callback.headers.get('location'), PANEL)
  } finally { server.close() }
})

test('a login goes back to the page it was started from, never to another site', async () => {
  mock.method(console, 'log', () => {})
  const { server, login } = await start()
  const landsOn = async (to: string) => (await login(PLAYER, { query: `?to=${encodeURIComponent(to)}` })).headers.get('location')
  try {
    assert.equal(await landsOn('/quiz/ann_01'), `${PANEL}quiz/ann_01`)
    assert.equal(await landsOn('/quiz?q=a.b&flagged=true'), `${PANEL}quiz?q=a.b&flagged=true`)
    for (const elsewhere of ['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', 'http://']) {
      assert.equal(await landsOn(elsewhere), PANEL, elsewhere)
    }
    assert.equal(new URL(await landsOn('/.//evil.example') ?? '').origin, new URL(PANEL).origin)
  } finally { server.close() }
})

test('someone in none of the chats is refused at login, with no session', async () => {
  mock.method(console, 'log', () => {})
  const { server, login, cookieOf } = await start()
  try {
    const callback = await login(STRANGER)
    assert.equal(callback.status, 403)
    assert.equal(cookieOf(callback, 'dot_session'), undefined)
  } finally { server.close() }
})

// As Telegram signs a launch of the bot's Mini App: who opened it, when, and what the link carried after startapp=
const launchData = (telegramId: string, { authDate = new Date(), startParam, token = BOT_TOKEN }: { authDate?: Date; startParam?: string; token?: string } = {}) => signedLaunch(token, {
  user: JSON.stringify({ id: Number(telegramId), first_name: 'Mini', last_name: `App ${telegramId}`, username: `user${telegramId}` }),
  auth_date: String(Math.floor(authDate.getTime() / 1000)),
  ...(startParam !== undefined && { start_param: startParam })
})

test('the login button inside Telegram opens the page in the bot\'s Mini App, which logs in whoever Telegram signed for, back on that page', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, launch, cookieOf, me } = await start()
  try {
    const opened = await fetch(`${base}/auth/telegram-app?to=${encodeURIComponent('/quiz?q=a.b&flagged=true')}`, { redirect: 'manual' })
    assert.equal(opened.status, 302)
    const link = new URL(opened.headers.get('location') ?? '')
    assert.equal(`${link.origin}${link.pathname}`, `https://t.me/${BOT_USERNAME}`)
    const startParam = link.searchParams.get('startapp') ?? ''
    assert.match(startParam, /^[\w-]+$/)

    const answer = await launch(launchData(PLAYER, { startParam }))
    assert.equal(answer.status, 200)
    assert.deepEqual(await answer.json(), { to: `${PANEL}quiz?q=a.b&flagged=true` })
    const who = ((await (await me(cookieOf(answer, 'dot_session'))).json()) as { json: { telegramId: string; name: string; role: string } }).json
    assert.deepEqual([who.telegramId, who.name, who.role], [PLAYER, `Mini App ${PLAYER}`, 'user'])
  } finally { server.close() }
})

test('a Mini App launch goes to the overview when its link named no page, a page too long for Telegram, or another site', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, launch } = await start()
  const landsOn = async (startParam?: string) => ((await (await launch(launchData(PLAYER, { startParam }))).json()) as { to: string }).to
  try {
    assert.equal(await landsOn(), PANEL)
    const tooLong = await fetch(`${base}/auth/telegram-app?to=/${'a'.repeat(400)}`, { redirect: 'manual' })
    assert.equal(new URL(tooLong.headers.get('location') ?? '').searchParams.get('startapp'), '')
    assert.equal(await landsOn(''), PANEL)
    assert.equal(await landsOn(Buffer.from('https://evil.example/').toString('base64url')), PANEL)
  } finally { server.close() }
})

test('Mini App launch data that Telegram did not sign, or signed over an hour ago, logs nobody in; someone in none of the chats is refused', async () => {
  mock.method(console, 'log', () => {})
  const errors = mock.method(console, 'error', () => {})
  const { server, launch, cookieOf } = await start()
  try {
    const signedForPlayer = new URLSearchParams(launchData(PLAYER))
    const posingAsAdmin = new URLSearchParams(signedForPlayer)
    posingAsAdmin.set('user', (signedForPlayer.get('user') ?? '').replace(PLAYER, ADMIN))
    const unsigned = new URLSearchParams(signedForPlayer)
    unsigned.delete('hash')
    const refused = [posingAsAdmin.toString(), unsigned.toString(), launchData(ADMIN, { token: '123:another-bot' }), launchData(ADMIN, { authDate: new Date(Date.now() - 61 * MINUTE_MS) }), 'not launch data']
    for (const initData of refused) {
      const answer = await launch(initData)
      assert.equal(answer.status, 400, initData)
      assert.equal(cookieOf(answer, 'dot_session'), undefined)
    }
    assert.equal(errors.mock.calls.filter(({ arguments: [line] }) => String(line).includes('Panel Mini App login')).length, refused.length)

    const stranger = await launch(launchData(STRANGER))
    assert.equal(stranger.status, 403)
    assert.equal(cookieOf(stranger, 'dot_session'), undefined)
  } finally { server.close() }
})

test('a Mini App login posted from a page on another origin is refused', async () => {
  const warnings = mock.method(console, 'warn', () => {})
  const { server, launch, cookieOf } = await start()
  try {
    const answer = await launch(launchData(ADMIN), 'https://evil.example')
    assert.equal(answer.status, 403)
    assert.equal(cookieOf(answer, 'dot_session'), undefined)
    assert.equal(warnings.mock.callCount(), 1)
  } finally { server.close() }
})

test('leaving a chat ends the role it gave within 5 minutes, without a new login; leaving all ends access', async () => {
  mock.method(console, 'log', () => {})
  const { server, me, members, sessionOf, roleOf } = await start()
  try {
    mock.timers.enable({ apis: ['Date'], now: Date.now() })
    const session = await sessionOf(ADMIN)
    members[CHATS.admin]?.delete(ADMIN)
    assert.equal(await roleOf(session), 'admin')

    mock.timers.tick(5 * MINUTE_MS)
    assert.equal(await roleOf(session), 'trainer')

    members[CHATS.trainer]?.delete(ADMIN)
    members[CHATS.user]?.delete(ADMIN)
    mock.timers.tick(5 * MINUTE_MS)
    assert.equal((await me(session)).status, 403)
  } finally { server.close() }
})

test('a missing, forged or expired session is 401, and logout ends one', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, me, sessionOf } = await start()
  try {
    mock.timers.enable({ apis: ['Date'], now: Date.now() })
    assert.equal((await me()).status, 401)
    assert.equal((await me('dot_session=forged')).status, 401)

    const expiring = await sessionOf(ADMIN)
    mock.timers.tick(7 * DAY_MS)
    assert.equal((await me(expiring)).status, 401)

    const session = await sessionOf(ADMIN)
    await fetch(`${base}/auth/logout`, { redirect: 'manual', headers: { cookie: session } })
    assert.equal((await me(session)).status, 401)
  } finally { server.close() }
})

test('the guest link opens the panel without a login, to read only; a wrong key, or no guest key set, opens nothing', async () => {
  mock.method(console, 'log', () => {})
  const { server, openGuestLink, guestCookie, post, roleOf, cookieOf } = await start()
  const closed = await start({})
  try {
    const opened = await openGuestLink(GUEST_KEY)
    assert.equal(opened.status, 302)
    assert.ok(!opened.headers.get('location')?.includes(GUEST_KEY))
    const guest = await guestCookie()
    assert.equal(await roleOf(guest), 'guest')
    assert.equal((await post('trainerSettings', guest)).status, 200)
    assert.equal((await post('updateTrainerSettings', guest)).status, 403)

    for (const refused of [await openGuestLink('wrong'), await openGuestLink(''), await closed.openGuestLink(GUEST_KEY), await closed.openGuestLink('')]) {
      assert.equal(refused.status, 403)
      assert.equal(cookieOf(refused, 'dot_guest'), undefined)
    }
    assert.equal((await closed.me(guest)).status, 401)
  } finally { server.close(); closed.server.close() }
})

test('a member who opens the guest link keeps their role, and is a guest once signed out of it or out of the chats', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, members, sessionOf, guestCookie, roleOf } = await start()
  try {
    mock.timers.enable({ apis: ['Date'], now: Date.now() })
    const guest = await guestCookie()
    const trainer = `${await sessionOf(TRAINER)}; ${guest}`
    const player = `${await sessionOf(PLAYER)}; ${guest}`
    assert.equal(await roleOf(trainer), 'trainer')
    assert.equal(await roleOf(player), 'user')

    members[CHATS.user]?.delete(PLAYER)
    mock.timers.tick(5 * MINUTE_MS)
    assert.equal(await roleOf(player), 'guest')

    const signedOut = await fetch(`${base}/auth/logout`, { redirect: 'manual', headers: { cookie: trainer } })
    assert.ok(signedOut.headers.getSetCookie().some(cookie => cookie.startsWith('dot_guest=;')))
    assert.equal(await roleOf(trainer), 'guest')
  } finally { server.close() }
})

test('a new guest key ends the access the old link gave', async () => {
  mock.method(console, 'log', () => {})
  const before = await start()
  const after = await start({ guestKey: 'n'.repeat(32) })
  try {
    const guest = await before.guestCookie()
    assert.equal((await before.me(guest)).status, 200)
    assert.equal((await after.me(guest)).status, 401)
  } finally { before.server.close(); after.server.close() }
})

test('a callback with a wrong state, or no login under way, is an error page, logged once each', async () => {
  mock.method(console, 'log', () => {})
  const errors = mock.method(console, 'error', () => {})
  const { server, base, login, cookieOf } = await start()
  try {
    const wrongState = await login(ADMIN, { state: 'forged' })
    const noLogin = await fetch(`${base}/auth/callback?code=${ADMIN}&state=s1`, { redirect: 'manual' })

    assert.equal(wrongState.status, 400)
    assert.equal(noLogin.status, 400)
    assert.equal(cookieOf(wrongState, 'dot_session'), undefined)
    assert.equal(errors.mock.calls.filter(({ arguments: [line] }) => String(line).includes('Panel login callback')).length, 2)
  } finally { server.close() }
})

test('the health check needs no session, and an unknown API path is 404 once signed in', async () => {
  mock.method(console, 'log', () => {})
  const { server, base, sessionOf } = await start()
  try {
    assert.equal((await fetch(`${base}/health/database`)).status, 200)
    const unknown = await fetch(`${base}/rpc/nothing`, { method: 'POST', headers: { cookie: await sessionOf(ADMIN) }, body: '{}' })
    assert.equal(unknown.status, 404)
  } finally { server.close() }
})

test('another app\'s cookie on the same domain, even one that does not decode, changes nothing', async () => {
  mock.method(console, 'log', () => {})
  const { server, sessionOf, roleOf } = await start()
  try {
    assert.equal(await roleOf(`other=%E0%A4%A; ${await sessionOf(TRAINER)}`), 'trainer')
  } finally { server.close() }
})

test('a call that breaks is a 500 and is logged; a refused one is not', async () => {
  mock.method(console, 'log', () => {})
  const errors = mock.method(console, 'error', () => {})
  const { server, sessionOf, post } = await start()
  try {
    const trainer = await sessionOf(TRAINER)
    assert.equal((await post('botSettings', trainer)).status, 403)
    assert.equal(errors.mock.callCount(), 0)
    assert.equal((await post('overview', trainer)).status, 500)
    assert.ok(errors.mock.callCount() > 0)
  } finally { server.close() }
})
