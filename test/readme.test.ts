import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { envVars } from '#config/env'
import { allCommands } from '#adapters/commands'
import { commandList } from '#adapters/commands/registry'
import { llmWriter } from '#adapters/ollama/llmWriter'
import { trainingMessages } from '#training/application/messages'
import { AttendanceMonitor } from '#training/application/attendance'
import { announcer } from '#training/application/announcer'
import { SeasonManager } from '#training/domain/season'
import { makeFakeBot } from './fakes/bot'
import { makeFakeTrainingHistory } from './fakes/trainingHistory'
import { makeFakeQuizPublisher, makeFakeRulesQuiz } from './fakes/rulesQuiz'
import { testConfig } from './fixtures/config'
import { senderFor } from '#adapters/telegram/sender'
import { timer } from '#adapters/scheduler/timer'

const readme = readFileSync('README.md', 'utf8')

/** Every command, as the admin chat's /help lists them. */
const adminHelp = (): string => {
  const config = testConfig()
  const bot = makeFakeBot()
  const seasonManager = new SeasonManager(config)
  const writer = llmWriter(config.ollama, null)
  const messages = trainingMessages(writer)
  const attendance = new AttendanceMonitor(config, seasonManager, messages, makeFakeTrainingHistory(), senderFor(bot.api), timer)
  const rulesQuiz = makeFakeRulesQuiz()
  const publisher = makeFakeQuizPublisher()
  return commandList(allCommands({
    config, seasonManager, messages, announcer: announcer({ config, messages, attendance, messenger: senderFor(bot.api) }), attendance, rulesQuiz, publisher,
    nextTraining: { mode: () => 'indoor' },
    llmEnabled: false, mtprotoUp: () => true, dependencies: async () => ({}), startedAt: new Date(), version: '0.0.0'
  }))
}

test('every env var the code or .env.example knows is in the README configuration table', () => {
  const table = readme.slice(readme.indexOf('## Configuration'), readme.indexOf('## Commands'))
  const exampleVars = [...readFileSync('.env.example', 'utf8').matchAll(/^([A-Z0-9_]+)=/gm)].map(m => m[1])
  const vars = new Set([...Object.keys(envVars.shape), ...exampleVars])
  assert.deepEqual([...vars].filter(name => !table.includes(`\`${name}\``)), [])
})

test('the README command list is the admin chat /help, as a block', () => {
  assert.ok(readme.includes(`\`\`\`\n${adminHelp()}\n\`\`\``), `README.md needs this block:\n${adminHelp()}`)
})
