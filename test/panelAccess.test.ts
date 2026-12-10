import './helpers/testEnv'
import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { type AddressInfo } from 'node:net'
import { startHealthServer, type HealthDependencies } from '#adapters/http/server'
import { panelRoutes } from '#adapters/api/http'
import { sessions } from '#adapters/db/sessions'
import { adminChatMembership } from '#adapters/telegram/membership'
import { panelAccess } from '#panel/application/access'
import { type IdentityProvider } from '#panel/ports'
import { migratedDatabase } from './helpers/database'
import { testConfig } from './fixtures/config'

const ADMIN_CHAT = '-300'
const OWNER = '1'
const ADMIN = '2'
const STRANGER = '3'
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

// The provider stand-in: the code names the user, the state must be the one start gave
const provider: IdentityProvider = {
  start: async () => ({ url: new URL('https://oauth.example/auth?state=s1'), check: { state: 's1', codeVerifier: 'v1' } }),
  finish: async (callbackUrl, { state }) => {
    if (callbackUrl.searchParams.get('state') !== state) throw new Error('state mismatch')
    const telegramId = callbackUrl.searchParams.get('code') ?? ''
    return { telegramId, name: `User ${telegramId}` }
  }
}

const unused = async () => { throw new Error('not probed here') }
// me needs none of them
const apiDeps = {
  config: testConfig(), settings: () => testConfig().team, status: unused, stateOf: () => 'regular' as const, trainingsAhead: () => [],
  overrides: { cancel: unused, move: unused, undo: unused }, audit: unused, settingsStore: { current: () => testConfig().team }, updateSettings: unused, attendanceYear: unused, quizCatalog: { list: unused, question: unused }, quizEdits: { submit: unused, approve: unused, reject: unused, requests: unused, stored: unused }, rulesQuiz: { answerDue: () => undefined }, nextTraining: { mode: () => 'outdoor' as const },
  historyReadable: () => true, dependencies: unused, startedAt: new Date(), version: '0.0.0'
}

const start = async () => {
  const members = new Set([Number(ADMIN)])
  const api = { getChatMember: async (_chat: string, userId: number) => ({ status: members.has(userId) ? 'member' : 'left' }) }
  // The library boundary: the stand-in answers the one Bot API call membership makes
  const access = panelAccess({ provider, sessions: sessions(await migratedDatabase()), isAdminChatMember: adminChatMembership(api as never, ADMIN_CHAT), ownerTelegramId: OWNER })
  const dependencies = { api: { getMe: unused, getChatMember: unused }, teamChatId: '-100', reader: { isConnected: () => true }, llm: { enabled: () => false, ping: unused }, database: { ping: async () => {} } } as unknown as HealthDependencies
  const server = startHealthServer(dependencies, 0, 50, panelRoutes(access, new URL('https://panel.example'), apiDeps))
  await once(server, 'listening')
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const cookieOf = (response: Response, name: string) => response.headers.getSetCookie().find(cookie => cookie.startsWith(`${name}=`))?.split(';')[0]
  const login = async (telegramId: string, state = 's1') => {
    const started = await fetch(`${base}/auth/login`, { redirect: 'manual' })
    const loginCookie = cookieOf(started, 'dot_login') ?? ''
    return await fetch(`${base}/auth/callback?code=${telegramId}&state=${state}`, { redirect: 'manual', headers: { cookie: loginCookie } })
  }
  const sessionOf = async (telegramId: string) => cookieOf(await login(telegramId), 'dot_session') ?? ''
  const me = (cookie?: string) => fetch(`${base}/rpc/me`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: '{}' })
  return { server, base, members, login, sessionOf, me, cookieOf }
}

afterEach(() => { mock.restoreAll(); mock.timers.reset() })

test('a login sets a session cookie, and me answers who it is, with the role', async () => {
  mock.method(console, 'log', () => {})
  const { server, me, sessionOf } = await start()
  try {
    const admin = await me(await sessionOf(ADMIN))
    assert.equal(admin.status, 200)
    assert.deepEqual(((await admin.json()) as { json: unknown }).json, { telegramId: ADMIN, name: `User ${ADMIN}`, role: 'admin' })

    const owner = await me(await sessionOf(OWNER))
    assert.equal(((await owner.json()) as { json: { role: string } }).json.role, 'owner')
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
    assert.equal(callback.headers.get('location'), '/')
  } finally { server.close() }
})

test('someone outside the admin chat is refused at login, with no session', async () => {
  mock.method(console, 'log', () => {})
  const { server, login, cookieOf } = await start()
  try {
    const callback = await login(STRANGER)
    assert.equal(callback.status, 403)
    assert.equal(cookieOf(callback, 'dot_session'), undefined)
  } finally { server.close() }
})

test('an admin removed from the admin chat is refused within 5 minutes', async () => {
  mock.method(console, 'log', () => {})
  const { server, me, members, sessionOf } = await start()
  try {
    mock.timers.enable({ apis: ['Date'], now: Date.now() })
    const session = await sessionOf(ADMIN)
    members.delete(Number(ADMIN))
    assert.equal((await me(session)).status, 200)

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

test('a callback with a wrong state, or no login under way, is an error page, logged once each', async () => {
  mock.method(console, 'log', () => {})
  const errors = mock.method(console, 'error', () => {})
  const { server, base, login, cookieOf } = await start()
  try {
    const wrongState = await login(ADMIN, 'forged')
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
    assert.equal((await fetch(`${base}/health/mtproto`)).status, 200)
    const unknown = await fetch(`${base}/rpc/nothing`, { method: 'POST', headers: { cookie: await sessionOf(ADMIN) }, body: '{}' })
    assert.equal(unknown.status, 404)
  } finally { server.close() }
})
