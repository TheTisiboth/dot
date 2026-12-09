import { readEnv } from './config'
import { loadConfig } from './config/env'
import { openDatabase } from './adapters/db/database'
import { seedQuizQuestions, syncQuizQuestions } from './adapters/db/quizBank'
import { quizPosts } from './adapters/db/quizPosts'
import { sentPosts } from './adapters/db/sentPosts'
import { QUIZ_QUESTIONS } from './quiz/data'
import { log } from './shared/logger'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const WEEK_MS = 7 * DAY_MS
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
    answeredAt: new Date(now - (DEV_POSTS - i) * WEEK_MS + HOUR_MS)
  }))
  const written = await quizPosts(database).importPosts(chat, posts)
  log.bot(written > 0 ? `Sample quiz posts written: ${written}` : 'The rules chat has quiz posts already, no sample written')
}

/** An announcement and its reminder for each of the last trainings, a week apart, in the team chat, unless it has posts already. */
const seedDevTrainingPosts = async (): Promise<void> => {
  const { teamChat } = config.telegram
  if (await database.trainingMessage.count({ where: { chatId: teamChat.chatId } }) > 0) {
    log.bot('The team chat has training posts already, no sample written')
    return
  }
  const store = sentPosts(database)
  const now = Date.now()
  for (let week = DEV_POSTS; week > 0; week--) {
    const trainingAt = new Date(now - week * WEEK_MS)
    await store.recordSent(teamChat, { trainingAt, post: 'announcement', messageId: 2 * week, sentAt: new Date(trainingAt.getTime() - DAY_MS) })
    await store.recordSent(teamChat, { trainingAt, post: 'attendanceReminder', messageId: 2 * week + 1, sentAt: new Date(trainingAt.getTime() - 3 * HOUR_MS) })
  }
  log.bot(`Sample training posts written: ${2 * DEV_POSTS}`)
}

try {
  if (sync) {
    log.bot(`Quiz questions synced from the fixture: ${await syncQuizQuestions(database, QUIZ_QUESTIONS)}`)
  } else {
    const inserted = await seedQuizQuestions(database, QUIZ_QUESTIONS)
    log.bot(inserted > 0 ? `Quiz questions seeded: ${inserted}` : 'Quiz questions already in the database, seed skipped')
  }
  if (dev) {
    await seedDevQuizPosts()
    await seedDevTrainingPosts()
  }
} catch (error) {
  log.error(sync ? 'Syncing quiz questions' : 'Seeding quiz questions', error)
  process.exitCode = 1
} finally {
  await database.$disconnect()
}
