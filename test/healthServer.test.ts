import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get as httpGet } from 'node:http'
import { type AddressInfo } from 'node:net'
import { Api } from 'grammy'
import { checkDependencies, startHealthServer, type HealthDependencies } from '#adapters/http/server'
import { pollingOutageLogger } from '#adapters/telegram/pollingOutageLogger'

const PROBE_TIMEOUT_MS = 50
const never = () => new Promise<never>(() => {})
const down = async () => { throw new Error('unreachable') }

interface Scenario { telegram?: () => Promise<unknown>; database?: () => Promise<void>; teamChatStatus?: string; mtproto?: boolean; ollama?: (() => Promise<void>) | 'disabled' }

const dependencies = ({ telegram = async () => ({ id: 7 }), database = async () => {}, teamChatStatus = 'administrator', mtproto = true, ollama = async () => {} }: Scenario = {}): HealthDependencies => ({
  api: { getMe: telegram, getChatMember: async () => ({ status: teamChatStatus }) } as unknown as HealthDependencies['api'],
  teamChatId: '-100',
  reader: { isConnected: () => mtproto },
  llm: {
    enabled: () => ollama !== 'disabled',
    ping: ollama === 'disabled' ? down : ollama
  },
  database: { ping: database }
})

afterEach(() => { mock.restoreAll() })

const checksOf = (scenario: Scenario) => checkDependencies(dependencies(scenario), PROBE_TIMEOUT_MS)

const get = async (scenario: Scenario, path: string) => {
  mock.method(console, 'log', () => {})
  const server = startHealthServer(dependencies(scenario), 0, PROBE_TIMEOUT_MS, undefined, '127.0.0.1')
  await once(server, 'listening')
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`)
    return { code: response.status, body: await response.json() as unknown }
  } finally {
    server.close()
  }
}

test('/health is 200 and every dependency ok when all answer', async () => {
  assert.equal((await get({}, '/health')).code, 200)
  assert.deepEqual(Object.values(await checksOf({})).map(check => check.status), ['ok', 'ok', 'ok', 'ok', 'ok'])
})

test('without a session, the answer is ok or down: no dependency named, no error', async () => {
  assert.deepEqual((await get({}, '/health')).body, { status: 'ok' })
  assert.deepEqual((await get({}, '/health/telegram')).body, { status: 'ok' })
  assert.deepEqual((await get({ telegram: down }, '/health')).body, { status: 'down' })
  assert.deepEqual((await get({ telegram: down }, '/health/telegram')).body, { status: 'down' })
})

test('/health is 503 with the database down, and /health/database too: the bot needs it', async () => {
  assert.equal((await get({ database: down }, '/health')).code, 503)
  assert.equal((await checksOf({ database: down })).database?.status, 'down')
  assert.equal((await get({ database: down }, '/health/database')).code, 503)
})

test('/health stays 200 when the bot is no admin of the team chat, and /health/reactions is 503', async () => {
  assert.equal((await get({ teamChatStatus: 'member' }, '/health')).code, 200)
  assert.equal((await get({ teamChatStatus: 'member' }, '/health/reactions')).code, 503)
  assert.equal((await get({ teamChatStatus: 'creator' }, '/health/reactions')).code, 200)
})

test('/health stays 200 with Ollama down, and /health/ollama is 503', async () => {
  assert.equal((await get({ ollama: down }, '/health')).code, 200)
  assert.equal((await checksOf({ ollama: down })).ollama?.status, 'down')
  assert.equal((await get({ ollama: down }, '/health/ollama')).code, 503)
})

test('/health stays 200 with Ollama disabled, and /health/ollama is 503', async () => {
  assert.equal((await get({ ollama: 'disabled' }, '/health')).code, 200)
  assert.equal((await checksOf({ ollama: 'disabled' })).ollama?.status, 'disabled')
  assert.equal((await get({ ollama: 'disabled' }, '/health/ollama')).code, 503)
})

test('/health stays 200 with MTProto disconnected, and /health/mtproto is 503', async () => {
  assert.equal((await get({ mtproto: false }, '/health')).code, 200)
  assert.equal((await checksOf({ mtproto: false })).mtproto?.status, 'down')
  assert.equal((await get({ mtproto: false }, '/health/mtproto')).code, 503)
})

test('/health is 503 when Telegram is down', async () => {
  assert.equal((await get({ telegram: down }, '/health')).code, 503)
  assert.equal((await checksOf({ telegram: down })).telegram?.status, 'down')
})

test('/health answers 503 within the timeout when Telegram hangs', async () => {
  assert.equal((await get({ telegram: never }, '/health')).code, 503)
  assert.equal((await checksOf({ ollama: never })).ollama?.status, 'down')
})

test('a malformed path is answered 404, not a crash', async () => {
  mock.method(console, 'log', () => {})
  const server = startHealthServer(dependencies(), 0, PROBE_TIMEOUT_MS, undefined, '127.0.0.1')
  await once(server, 'listening')
  try {
    // fetch would normalise the path; a raw request sends it as an attacker would
    const code = await new Promise<number | undefined>((resolve, reject) => {
      httpGet({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, path: '//[' }, response => { response.resume(); resolve(response.statusCode) }).on('error', reject)
    })
    assert.equal(code, 404)
  } finally {
    server.close()
  }
})

test('an unknown dependency is 404', async () => {
  assert.equal((await get({}, '/health/nope')).code, 404)
})

const replies: Array<'ok' | 'refused' | 'unreachable'> = []
const api = new Api('1000:test-token', {
  fetch: (async () => {
    const reply = replies.shift()
    if (reply === 'unreachable') throw new Error('network down')
    const body = reply === 'refused' ? { ok: false, error_code: 502, description: 'Bad Gateway' } : { ok: true, result: [] }
    return new Response(JSON.stringify(body))
  }) as unknown as typeof fetch
})
api.config.use(pollingOutageLogger())

test('a polling outage logs once per failure streak, and once on recovery', async () => {
  const warnings = mock.method(console, 'warn', () => {})
  const infos = mock.method(console, 'log', () => {})
  replies.push('unreachable', 'refused', 'unreachable', 'ok', 'ok', 'refused')

  for (let poll = 0; poll < 6; poll++) await api.getUpdates().catch(() => {})

  assert.equal(warnings.mock.callCount(), 2)
  assert.equal(infos.mock.callCount(), 1)
})
