import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RETENTION_DAYS, retentionCutoff } from '#training/domain/retention'
import { purgeExpiredTrainings } from '#training/application/purge'
import { DAY_MS } from '#shared/time'

const NOW = new Date(Date.UTC(2026, 11, 9, 4, 30))

test('the cutoff is exactly 14 days before now', () => {
  assert.equal(RETENTION_DAYS, 14)
  assert.equal(NOW.getTime() - retentionCutoff(NOW).getTime(), 14 * DAY_MS)
})

const fakeStore = (fail = false) => {
  const calls: Array<{ method: string; cutoff: Date }> = []
  const store = {
    deleteTrainingsBefore: async (cutoff: Date) => { calls.push({ method: 'delete', cutoff }); if (fail) throw new Error('database locked'); return 3 },
    countTrainingsBefore: async (cutoff: Date) => { calls.push({ method: 'count', cutoff }); return 3 }
  }
  return { store, calls }
}

test('the purge deletes before the cutoff when on, and only counts when off', async t => {
  t.mock.method(console, 'log', () => undefined)
  const on = fakeStore()
  const off = fakeStore()

  await purgeExpiredTrainings(on.store, NOW, true)
  await purgeExpiredTrainings(off.store, NOW, false)

  assert.deepEqual(on.calls, [{ method: 'delete', cutoff: retentionCutoff(NOW) }])
  assert.deepEqual(off.calls, [{ method: 'count', cutoff: retentionCutoff(NOW) }])
})

test('a failed purge is logged, not thrown', async t => {
  const error = t.mock.method(console, 'error', () => undefined)
  await purgeExpiredTrainings(fakeStore(true).store, NOW, true)
  assert.ok(error.mock.callCount() > 0)
})
