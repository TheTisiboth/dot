import { type ServerType, serve } from '@hono/node-server'
import type { Api } from 'grammy'
import { type Context, Hono } from 'hono'
import { withTimeout } from '#shared/async'
import { EMOJIS } from '#shared/emojis'
import { errorMessage, log } from '#shared/logger'

// Fixed: the compose port mapping and healthcheck use it
export const HEALTH_PORT = 3004
// Below the compose healthcheck timeout (10s), so a hanging dependency answers 503 instead of no answer
export const PROBE_TIMEOUT_MS = 5_000

type Status = 'ok' | 'disabled' | 'down'

export interface Check {
  status: Status;
  responseTimeMs?: number;
  error?: string;
}

export interface HealthDependencies {
  api: Pick<Api, 'getMe' | 'getChatMember'>;
  /** Reactions reach the bot only while it is an admin there. */
  teamChatId: string;
  llm: { enabled: () => boolean; ping: () => Promise<void> };
  database: { ping: () => Promise<void> };
}

const probe = async (name: string, run: () => Promise<unknown>, timeoutMs: number): Promise<Check> => {
  const startedAt = Date.now()
  try {
    await withTimeout(run(), timeoutMs, `${name} did not answer within ${timeoutMs}ms`)
    return { status: 'ok', responseTimeMs: Date.now() - startedAt }
  } catch (error) {
    return { status: 'down', responseTimeMs: Date.now() - startedAt, error: errorMessage(error) }
  }
}

const isTeamChatAdmin = async (api: HealthDependencies['api'], teamChatId: string): Promise<void> => {
  const { status } = await api.getChatMember(teamChatId, (await api.getMe()).id)
  if (status !== 'administrator' && status !== 'creator') throw new Error(`the bot is ${status} of the team chat, not an admin: no reaction reaches it`)
}

const dependencyChecks = ({ api, teamChatId, llm, database }: HealthDependencies, timeoutMs: number): Record<string, () => Promise<Check>> => ({
  telegram: () => probe('Telegram', () => api.getMe(), timeoutMs),
  database: () => probe('Database', () => database.ping(), timeoutMs),
  reactions: () => probe('Reactions', () => isTeamChatAdmin(api, teamChatId), timeoutMs),
  ollama: async () => llm.enabled()
    ? probe('Ollama', () => llm.ping(), timeoutMs)
    : { status: 'disabled' }
})

const runAll = async (checks: Record<string, () => Promise<Check>>): Promise<Record<string, Check>> =>
  Object.fromEntries(await Promise.all(Object.entries(checks).map(async ([name, check]) => [name, await check()] as const)))

/** Every dependency's status, from the probes of `GET /health`. */
export const checkDependencies = (dependencies: HealthDependencies, timeoutMs: number): Promise<Record<string, Check>> =>
  runAll(dependencyChecks(dependencies, timeoutMs))

// Answered without a session: no detail here, the /health command and the panel have them
const answer = (c: Context, ok: boolean) => ok ? c.json({ status: 'ok' }) : c.json({ status: 'down' }, 503)

const notFound = (c: Context) => c.json({ error: 'Not found' }, 404)

/**
 * `GET /health`: 503 only when Telegram or the database is down. `GET /health/<telegram|database|reactions|ollama>`:
 * 503 when that one is not ok. Any other path goes to `routes`.
 * No `host`: every address. Tests pass 127.0.0.1: on macOS another process there can hold the same port, and answers instead.
 */
export const startHealthServer = (dependencies: HealthDependencies, port: number, timeoutMs: number, routes?: Hono, host?: string): ServerType => {
  const checks = dependencyChecks(dependencies, timeoutMs)
  const app = new Hono()
    .all('/health', async c => {
      const [telegram, database] = await Promise.all([checks.telegram(), checks.database()])
      // Only Telegram and the database are vital: without reactions or Ollama the bot still posts, with templates as the LLM fallback
      return answer(c, telegram.status === 'ok' && database.status === 'ok')
    })
    .all('/health/:name', async c => {
      const name = c.req.param('name')
      return Object.hasOwn(checks, name) ? answer(c, (await checks[name]()).status === 'ok') : notFound(c)
    })
    .all('/health*', notFound)
    .notFound(notFound)
    .onError((error, c) => {
      log.error(`HTTP ${c.req.path}`, error)
      return c.body(null, 500)
    })
  if (routes) app.route('/', routes)
  return serve({ fetch: app.fetch, port, hostname: host }, () => { log.bot(`${EMOJIS.ROBOT} Health server listening on port ${port}`) })
}
