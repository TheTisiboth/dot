import { readFileSync } from 'node:fs'
import { Bot } from 'grammy'
import { Ollama } from 'ollama'
import { z } from 'zod'
import { readEnv } from './config'
import { type BotConfig, loadConfig } from './config/env'
import { createMtprotoClient } from './adapters/mtproto/client'
import { openDatabase } from './adapters/db/database'
import { buildApp } from './app'
import { HEALTH_PORT } from './adapters/http/server'
import { log } from './shared/logger'

const loadConfigOrExit = (): BotConfig => {
  try {
    return loadConfig(readEnv())
  } catch (error) {
    console.error(`❌ ${error instanceof Error ? error.message : String(error)}\n\nPlease check your .env file.`)
    process.exit(1)
  }
}

const config = loadConfigOrExit()
// One level up from both src/ (dev) and dist/ (prod), where the image copies it too
const { version } = z.object({ version: z.string() }).parse(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')))
const app = buildApp(config, {
  bot: new Bot(config.telegram.token),
  mtproto: createMtprotoClient(config.mtproto),
  // Built either way: no I/O until the first call, and the LLM toggle is a team setting
  ollama: new Ollama({ host: config.ollama.host }),
  database: openDatabase(config.database.url)
}, HEALTH_PORT, version)

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled Rejection', reason)
})

process.on('uncaughtException', (error) => {
  log.error('Uncaught Exception', error)
  process.exit(1)
})

let shuttingDown = false
const shutdown = (signal: string): void => {
  if (shuttingDown) return
  shuttingDown = true

  log.bot(`Received ${signal}, stopping...`)
  void app.stop().then(() => {
    log.bot('Stopped, exiting')
    process.exit(0)
  })
}

process.on('SIGTERM', () => { shutdown('SIGTERM') })
process.on('SIGINT', () => { shutdown('SIGINT') })

// Polling only gives up on a rejected token or a second poller (409, e.g. a deploy overlap): exit so Docker restarts it
app.start((error) => {
  log.error('Telegram polling stopped', error)
  process.exit(1)
}).catch((error: unknown) => {
  log.error('Starting', error)
  process.exit(1)
})
