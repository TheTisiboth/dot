import './helpers/testEnv'
import { test, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { Api, helpers } from 'telegram'
import { type MtprotoClient, MtprotoConnection } from '#adapters/mtproto/client'

const flush = async () => await new Promise(resolve => setImmediate(resolve))

interface FakeClient {
  connected: boolean;
  connects: number;
  disconnects: number;
  reads: number;
}

/** A connected reader over a GramJS client stand-in: `answer` answers each request, in order. */
const readerWith = async (answer: (attempt: number) => Promise<unknown>, state: Partial<FakeClient> = {}) => {
  const client: FakeClient & Record<string, unknown> = {
    connected: false,
    connects: 0,
    disconnects: 0,
    reads: 0,
    connect: async () => { client.connects++; client.connected = true },
    getDialogs: async () => [],
    disconnect: async () => { client.disconnects++; client.connected = false },
    invoke: async () => await answer(++client.reads)
  }
  // The library boundary: the fake implements only the GramJS methods the reader calls
  const connection = new MtprotoConnection(client as unknown as MtprotoClient)
  const read = async () => await connection.request('read', client => client.invoke(new Api.Ping({ pingId: helpers.returnBigInt(0) })))
  await connection.connect()
  Object.assign(client, { connects: 0, ...state })
  return { read, client }
}

const ANSWER = {}
const never = async (): Promise<never> => await new Promise<never>(() => undefined)

beforeEach(() => { mock.timers.enable({ apis: ['setTimeout'] }) })
afterEach(() => { mock.timers.reset() })

test('a request on a dead connection times out, reconnects and retries once', async () => {
  const { read, client } = await readerWith(async attempt => attempt === 1 ? await never() : ANSWER)

  const answer = read()
  await flush()
  mock.timers.tick(30_000)

  assert.equal(await answer, ANSWER)
  assert.equal(client.reads, 2)
  assert.equal(client.disconnects, 1)
  assert.equal(client.connects, 1)
})

test('a request that hangs again after reconnecting is rejected, never left pending', async () => {
  const { read, client } = await readerWith(never)

  const rejected = assert.rejects(read(), /timed out/)
  await flush()
  mock.timers.tick(30_000)
  await flush()
  await flush()
  mock.timers.tick(30_000)
  await rejected

  assert.equal(client.reads, 2)
})

test('a Telegram error is not retried: a new connection would fail the same way', async () => {
  const { read, client } = await readerWith(async () => { throw new Error('CHANNEL_PRIVATE') })

  await assert.rejects(read(), /CHANNEL_PRIVATE/)
  assert.equal(client.reads, 1)
  assert.equal(client.connects, 0)
})

test('a client GramJS gave up reconnecting is reopened before the request', async () => {
  const { read, client } = await readerWith(async () => ANSWER, { connected: false })

  assert.equal(await read(), ANSWER)
  assert.equal(client.connects, 1)
  assert.equal(client.reads, 1)
})
