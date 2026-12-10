import { readEnv } from './config'
import { loadConfig } from './config/env'
import { openDatabase } from './adapters/db/database'
import { seedQuizQuestions, syncQuizQuestions } from './adapters/db/quizBank'
import { quizPosts } from './adapters/db/quizPosts'
import { QUIZ_QUESTIONS } from './quiz/data'
import { log } from './shared/logger'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const DEV_POSTS = 5

// By hand only: the fixture then overwrites the database's copy of each of its questions
const sync = process.argv.includes('--sync')
// Local only: sample rows to look at, never passed by the production start
const dev = process.argv.includes('--dev')
const config = loadConfig(readEnv())
const database = openDatabase(config.database.url)

/** Answered quiz posts, a week apart, in the rules chat: message ids that chat does not have, so nothing replies to them. */
const seedDevQuizPosts = async (): Promise<void> => {
  const chat = config.rulesQuiz.chat
  if (!chat) {
    log.bot('RULES_CHAT_ID unset, no sample quiz posts')
    return
  }
  const now = Date.now()
  const posts = QUIZ_QUESTIONS.slice(0, DEV_POSTS).map((question, i) => ({
    messageId: i + 1,
    questionId: question.id,
    postedAt: new Date(now - (DEV_POSTS - i) * WEEK_MS),
    answeredAt: new Date(now - (DEV_POSTS - i) * WEEK_MS + 60 * 60 * 1000)
  }))
  const written = await quizPosts(database).importPosts(chat, posts)
  log.bot(written > 0 ? `Sample quiz posts written: ${written}` : 'The rules chat has quiz posts already, no sample written')
}

try {
  if (sync) {
    log.bot(`Quiz questions synced from the fixture: ${await syncQuizQuestions(database, QUIZ_QUESTIONS)}`)
  } else {
    const inserted = await seedQuizQuestions(database, QUIZ_QUESTIONS)
    log.bot(inserted > 0 ? `Quiz questions seeded: ${inserted}` : 'Quiz questions already in the database, seed skipped')
  }
  if (dev) await seedDevQuizPosts()
} catch (error) {
  log.error(sync ? 'Syncing quiz questions' : 'Seeding quiz questions', error)
  process.exitCode = 1
} finally {
  await database.$disconnect()
}
