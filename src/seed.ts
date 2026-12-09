import { readEnv } from './config'
import { loadConfig } from './config/env'
import { openDatabase } from './adapters/db/database'
import { seedQuizQuestions, syncQuizQuestions } from './adapters/db/quizBank'
import { QUIZ_QUESTIONS } from './quiz/data'
import { log } from './shared/logger'

// By hand only: the fixture then overwrites the database's copy of each of its questions
const sync = process.argv.includes('--sync')
const database = openDatabase(loadConfig(readEnv()).database.url)

try {
  if (sync) {
    log.bot(`Quiz questions synced from the fixture: ${await syncQuizQuestions(database, QUIZ_QUESTIONS)}`)
  } else {
    const inserted = await seedQuizQuestions(database, QUIZ_QUESTIONS)
    log.bot(inserted > 0 ? `Quiz questions seeded: ${inserted}` : 'Quiz questions already in the database, seed skipped')
  }
} catch (error) {
  log.error(sync ? 'Syncing quiz questions' : 'Seeding quiz questions', error)
  process.exitCode = 1
} finally {
  await database.$disconnect()
}
