import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { askedIdsDifference, latestQuizDifference } from '#quiz/application/historyDifference'

test('asked ids: the same counts per question match whatever their order', () => {
  assert.equal(askedIdsDifference(['a', 'b', 'a'], ['a', 'a', 'b']), undefined)
})

test('asked ids: a question asked a different number of times is named', () => {
  const differs = askedIdsDifference(['a', 'b', 'a'], ['a', 'b'])
  assert.ok(differs)
  assert.match(differs, /\ba\b/)
  assert.doesNotMatch(differs, /\bb\b/)
})

test('latest quiz: the post time is ignored, poll, question and answered state are not', () => {
  const latest = { messageId: 5, questionId: 'r1_01', postedAt: new Date(1000), answered: false }
  assert.equal(latestQuizDifference(latest, { ...latest, postedAt: new Date(2000) }), undefined)
  assert.ok(latestQuizDifference(latest, { ...latest, answered: true }))
  assert.ok(latestQuizDifference(latest, { ...latest, messageId: 6 }))
  assert.ok(latestQuizDifference(latest, undefined))
  assert.equal(latestQuizDifference(undefined, undefined), undefined)
})
