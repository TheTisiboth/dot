import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { Bot, type Transformer } from 'grammy'
import { SHUTDOWN_DEADLINE_MS, buildApp } from '#app'
import type { MtprotoClient } from '#adapters/mtproto/client'
import { testConfig } from './fixtures/config'
import { settle } from './helpers/clock'
import { migratedDatabase } from './helpers/database'
import { openDatabase } from '#adapters/db/database'

afterEach(() => { mock.timers.reset() })

const RESULTS: Record<string, unknown> = {
  getMe: { id: 1, is_bot: true, first_name: 'Dot', username: 'dot_bot' },
  getUpdates: []
}

/** A grammY bot whose every Bot API call is answered offline; a long poll waits until polling stops. `polls` gets each getUpdates payload. */
const offlineBot = (polls: Array<Record<string, unknown>> = []) => {
  const bot = new Bot('1000:test-token')
  const offline: Transformer = async (_prev, method, payload, signal) => {
    if (method === 'getUpdates') polls.push(payload)
    if (method === 'getUpdates' && 'timeout' in payload) await new Promise(resolve => { signal?.addEventListener('abort', resolve) })
    // The library boundary: each method's result type is generic over the method name
    return { ok: true, result: RESULTS[method] ?? true } as Awaited<ReturnType<Transformer>>
  }
  bot.api.config.use(offline)
  return bot
}

/** A GramJS client stand-in with an empty history; `disconnect` can be made to hang. */
const fakeMtproto = ({ disconnect = async () => {} }: { disconnect?: () => Promise<void> } = {}) => {
  const client = {
    connected: false,
    connect: async () => { client.connected = true },
    disconnect,
    getDialogs: async () => [],
    getInputEntity: async () => ({}),
    invoke: async () => ({ messages: [] }),
    getMessages: async () => []
  }
  // The library boundary: the fake implements only the GramJS methods the app calls
  return client as unknown as MtprotoClient
}

/** The handles open now that were not in `before`; the runner's own come and go. */
const openedSince = (before: string[]) => {
  const left = [...before]
  return process.getActiveResourcesInfo().filter(handle => {
    // A file read or write in flight (the coverage writer's) ends by itself: it is no open handle
    if (handle.startsWith('FSReq')) return false
    const index = left.indexOf(handle)
    if (index === -1) return true
    left.splice(index, 1)
    return false
  })
}

test('a started app, once stopped, leaves no open handle: polling, cron, timers, health server, MTProto', async () => {
  const before = process.getActiveResourcesInfo()
  const bot = offlineBot()
  let disconnected = false
  const app = buildApp(testConfig(), { bot, mtproto: fakeMtproto({ disconnect: async () => { disconnected = true } }), ollama: null, database: await migratedDatabase() }, 0, '0.0.0')

  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })
  assert.ok(bot.isRunning())
  assert.notDeepEqual(openedSince(before), [])

  await app.stop()
  await settle()

  assert.equal(bot.isRunning(), false)
  assert.ok(disconnected)
  assert.deepEqual(openedSince(before), [])
})

test('polling asks Telegram for commands, button taps and reactions: a type left out never reaches the bot', async () => {
  const polls: Array<Record<string, unknown>> = []
  const app = buildApp(testConfig(), { bot: offlineBot(polls), mtproto: fakeMtproto(), ollama: null, database: await migratedDatabase() }, 0, '0.0.0')

  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })
  await app.stop()

  const allowed = polls.map(payload => payload.allowed_updates).find(Array.isArray) as string[] | undefined
  for (const type of ['message', 'callback_query', 'message_reaction']) assert.ok(allowed?.includes(type), type)
})

test('stop resolves within the deadline when the MTProto disconnect hangs', async () => {
  const database = await migratedDatabase()
  // Before building: timers armed for real could not be cleared once setTimeout is mocked
  mock.timers.enable({ apis: ['setTimeout'] })
  const app = buildApp(testConfig(), { bot: offlineBot(), mtproto: fakeMtproto({ disconnect: () => new Promise(() => {}) }), ollama: null, database }, 0, '0.0.0')
  await app.start(error => { assert.fail(`polling stopped: ${String(error)}`) })

  let stopped = false
  const stopping = app.stop().then(() => { stopped = true })
  await settle()
  assert.equal(stopped, false)

  mock.timers.tick(SHUTDOWN_DEADLINE_MS)
  await stopping
  assert.ok(stopped)
})

test('a database the bot cannot open stops the start, before polling begins', async () => {
  const bot = offlineBot()
  const database = openDatabase('file:/nonexistent/dir/dot.db')
  const app = buildApp(testConfig(), { bot, mtproto: fakeMtproto(), ollama: null, database }, 0, '0.0.0')

  await assert.rejects(app.start(error => { assert.fail(`polling stopped: ${String(error)}`) }))
  assert.equal(bot.isRunning(), false)
  await database.$disconnect()
})
