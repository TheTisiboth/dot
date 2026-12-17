import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { envVars } from '#config/env'
import { allCommands } from '#adapters/commands'
import { commandList } from '#adapters/commands/registry'
import { announcer } from '#training/application/announcer'
import { trainingOverrides } from '#training/application/overrides'
import { makeFakeBot } from './fakes/bot'
import { makeFakeOverrideStore, makeFakeTrainingStore } from './fakes/trainingHistory'
import { makeFakeQuizBank, makeFakeQuizPublisher, makeFakeRulesQuiz } from './fakes/rulesQuiz'
import { calendarOf, testConfig } from './fixtures/config'
import { senderFor } from '#adapters/telegram/sender'
import { attendanceMonitor, templateMessages } from './attendanceMonitor'

const readme = readFileSync('README.md', 'utf8')
const configuration = readFileSync('docs/configuration.md', 'utf8')

/** Every command, as the admin chat's /help lists them. */
const adminHelp = (): string => {
  const config = testConfig()
  const bot = makeFakeBot()
  const calendar = calendarOf(config)
  const messages = templateMessages(config)
  const attendance = attendanceMonitor({ config, api: bot.api, calendar, messages })
  const rulesQuiz = makeFakeRulesQuiz()
  const publisher = makeFakeQuizPublisher()
  return commandList(allCommands({
    config, settings: () => config.team, calendar, messages, overrides: trainingOverrides({ config, calendar, store: makeFakeOverrideStore(), attendance, messenger: senderFor(bot.api) }), announcer: announcer({ config, settings: () => config.team, messages, attendance, messenger: senderFor(bot.api), store: makeFakeTrainingStore() }), attendance, rulesQuiz, publisher,
    nextTraining: { mode: () => 'indoor' }, bank: makeFakeQuizBank(), backfillAttendance: async () => ({ filled: 0, failed: 0, notFound: 0 }), recoverVotes: async () => [],
    llmEnabled: () => false, dependencies: async () => ({}), startedAt: new Date(), version: '0.0.0'
  }))
}

test('every env var the code or .env.example knows is in the configuration table', () => {
  const exampleVars = [...readFileSync('.env.example', 'utf8').matchAll(/^([A-Z0-9_]+)=/gm)].map(m => m[1])
  const vars = new Set([...Object.keys(envVars.shape), ...exampleVars])
  assert.deepEqual([...vars].filter(name => !configuration.includes(`\`${name}\``)), [])
})

test('the README command list is the admin chat /help, as a block', () => {
  assert.ok(readme.includes(`\`\`\`\n${adminHelp()}\n\`\`\``), `README.md needs this block:\n${adminHelp()}`)
})
