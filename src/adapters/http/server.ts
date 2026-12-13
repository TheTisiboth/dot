import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { Api } from 'grammy'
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
  reader: { isConnected: () => boolean };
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

const dependencyChecks = ({ api, teamChatId, reader, llm, database }: HealthDependencies, timeoutMs: number): Record<string, () => Promise<Check>> => ({
  telegram: () => probe('Telegram', () => api.getMe(), timeoutMs),
  database: () => probe('Database', () => database.ping(), timeoutMs),
  reactions: () => probe('Reactions', () => isTeamChatAdmin(api, teamChatId), timeoutMs),
  mtproto: async () => ({ status: reader.isConnected() ? 'ok' : 'down' }),
  ollama: async () => llm.enabled()
    ? probe('Ollama', () => llm.ping(), timeoutMs)
    : { status: 'disabled' }
})

const runAll = async (checks: Record<string, () => Promise<Check>>): Promise<Record<string, Check>> =>
  Object.fromEntries(await Promise.all(Object.entries(checks).map(async ([name, check]) => [name, await check()] as const)))

/** Every dependency's status, from the probes of `GET /health`. */
export const checkDependencies = (dependencies: HealthDependencies, timeoutMs: number): Promise<Record<string, Check>> =>
  runAll(dependencyChecks(dependencies, timeoutMs))

const respond = async (path: string, checks: Record<string, () => Promise<Check>>): Promise<{ code: number; body: object }> => {
  // Answered without a session: no detail here, the /health command and the panel have them
  const answer = (ok: boolean) => ok ? { code: 200, body: { status: 'ok' } } : { code: 503, body: { status: 'down' } }
  if (path === '/health') {
    const [telegram, database] = await Promise.all([checks.telegram(), checks.database()])
    // Only Telegram and the database are vital: without reactions, MTProto or Ollama the bot still posts, with templates as the LLM fallback
    return answer(telegram.status === 'ok' && database.status === 'ok')
  }
  const name = path.startsWith('/health/') ? path.slice('/health/'.length) : ''
  if (!Object.hasOwn(checks, name)) return { code: 404, body: { error: 'Not found' } }
  return answer((await checks[name]()).status === 'ok')
}

/** Other routes on this server: resolves to whether it answered `path`. */
export type Routes = (req: IncomingMessage, res: ServerResponse, path: string) => Promise<boolean>

/**
 * `GET /health`: 503 only when Telegram or the database is down. `GET /health/<telegram|database|reactions|mtproto|ollama>`:
 * 503 when that one is not ok. Any other path goes to `routes` first.
 * No `host`: every address. Tests pass 127.0.0.1: on macOS another process there can hold the same port, and answers instead.
 */
export const startHealthServer = (dependencies: HealthDependencies, port: number, timeoutMs: number, routes?: Routes, host?: string): Server => {
  const checks = dependencyChecks(dependencies, timeoutMs)

  const answer = async (req: IncomingMessage, res: ServerResponse, path: string): Promise<void> => {
    if (!path.startsWith('/health') && await routes?.(req, res, path)) return
    const { code, body } = await respond(path, checks)
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(body))
  }

  const server = createServer((req, res) => {
    // Not `new URL`: it throws on a malformed path, outside the catch below, and would crash the bot
    const path = (req.url ?? '').split('?')[0]
    answer(req, res, path).catch((error: unknown) => {
      log.error(`HTTP ${path}`, error)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
  })
  server.listen(port, host, () => { log.bot(`${EMOJIS.ROBOT} Health server listening on port ${port}`) })
  return server
}
