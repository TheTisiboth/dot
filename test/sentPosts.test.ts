import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sentPosts } from '#adapters/db/sentPosts'
import { migratedDatabase } from './helpers/database'
import { quizPosts } from '#adapters/db/quizPosts'

const TEAM = { chatId: '-100', threadId: 3 }
const TRAINERS = { chatId: '-300' }
const at = (day: number, hour: number) => new Date(Date.UTC(2026, 11, day, hour))
const TRAINING = at(10, 19)

test('the announcement of a training is its newest one there, never another training\'s', async () => {
  const store = sentPosts(await migratedDatabase())
  await store.recordSent(TEAM, { trainingAt: at(3, 19), post: 'announcement', messageId: 5, sentAt: at(2, 19) })
  await store.recordSent(TEAM, { trainingAt: TRAINING, post: 'announcement', messageId: 10, sentAt: at(9, 19) })
  await store.recordSent(TEAM, { trainingAt: TRAINING, post: 'keyRequest', messageId: 11, sentAt: at(9, 19) })
  await store.recordSent(TEAM, { trainingAt: TRAINING, post: 'announcement', messageId: 12, sentAt: at(9, 20) })

  assert.equal(await store.findAnnouncement(TEAM, TRAINING), 12)
  assert.equal(await store.findAnnouncement(TEAM, at(17, 19)), undefined)
  assert.equal(await store.findAnnouncement({ chatId: '-100' }, TRAINING), undefined)
})

test('a post counts as sent for its training and its chat only', async () => {
  const store = sentPosts(await migratedDatabase())
  await store.recordSent(TRAINERS, { trainingAt: at(3, 19), post: 'cancellationNotice', messageId: 7, sentAt: at(3, 18) })
  assert.equal(await store.hasSent(TRAINERS, TRAINING, 'cancellationNotice'), false)

  await store.recordSent(TRAINERS, { trainingAt: TRAINING, post: 'cancellationNotice', messageId: 8, sentAt: at(10, 18) })

  assert.equal(await store.hasSent(TRAINERS, TRAINING, 'cancellationNotice'), true)
  assert.equal(await store.hasSent(TRAINERS, TRAINING, 'trainerRequest'), false)
  assert.equal(await store.hasSent(TEAM, TRAINING, 'cancellationNotice'), false)
})

test('the purge deletes the rows of trainings before the cutoff, keeps the later ones and every quiz row', async () => {
  const database = await migratedDatabase()
  const store = sentPosts(database)
  const quiz = quizPosts(database)
  await store.recordSent(TEAM, { trainingAt: at(3, 19), post: 'announcement', messageId: 5, sentAt: at(2, 19) })
  await store.recordSent(TRAINERS, { trainingAt: at(3, 19), post: 'cancellationNotice', messageId: 6, sentAt: at(3, 18) })
  await store.recordSent(TEAM, { trainingAt: TRAINING, post: 'announcement', messageId: 10, sentAt: at(9, 19) })
  await quiz.recordPost({ chatId: '-400' }, { messageId: 1, questionId: 'r1_01', postedAt: at(1, 18) })

  assert.equal(await store.countTrainingsBefore(TRAINING), 2)
  assert.equal(await store.deleteTrainingsBefore(TRAINING), 2)

  assert.equal(await store.countTrainingsBefore(TRAINING), 0)
  assert.equal(await store.findAnnouncement(TEAM, TRAINING), 10)
  assert.deepEqual(await quiz.getAskedQuizIds({ chatId: '-400' }), ['r1_01'])
})
