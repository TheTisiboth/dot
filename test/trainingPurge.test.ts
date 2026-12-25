import '#test/helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { retentionCutoff } from '#training/domain/retention'
import { purgeExpiredTrainings } from '#training/application/purge'
import { DAY_MS } from '#shared/time'

const NOW = new Date(Date.UTC(2026, 11, 9, 4, 30))

test('the cutoff is exactly the retention before now', () => {
  for (const days of [14, 365, 730]) assert.equal(NOW.getTime() - retentionCutoff(NOW, days).getTime(), days * DAY_MS, `${days}`)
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

  await purgeExpiredTrainings(on.store, NOW, { enabled: true, retentionDays: 365 })
  await purgeExpiredTrainings(off.store, NOW, { enabled: false, retentionDays: 365 })

  assert.deepEqual(on.calls, [{ method: 'delete', cutoff: retentionCutoff(NOW, 365) }])
  assert.deepEqual(off.calls, [{ method: 'count', cutoff: retentionCutoff(NOW, 365) }])
})

test('a failed purge is logged, not thrown', async t => {
  const error = t.mock.method(console, 'error', () => undefined)
  await purgeExpiredTrainings(fakeStore(true).store, NOW, { enabled: true, retentionDays: 14 })
  assert.ok(error.mock.callCount() > 0)
})
