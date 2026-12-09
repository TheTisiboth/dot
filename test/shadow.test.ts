import './helpers/testEnv'
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { shadowed, type ShadowCheck } from '#shared/shadow'

const sameNumber = (primary: number, shadow: number) => primary === shadow ? undefined : `${primary} vs ${shadow}`

const check = (overrides: Partial<ShadowCheck> = {}) => {
  const reports: string[] = []
  return { reports, check: { names: ['MTProto', 'the database'], timeoutMs: 50, report: async (text: string) => { reports.push(text) }, ...overrides } as const }
}

test('the primary\'s answer is returned, and a matching shadow is not reported', async () => {
  const { reports, check: options } = check()
  assert.equal(await shadowed('count', async () => 1, async () => 1, sameNumber, options), 1)
  assert.deepEqual(reports, [])
})

test('a mismatch is reported once, with what differs, and the primary still answers', async () => {
  const { reports, check: options } = check()
  assert.equal(await shadowed('count', async () => 1, async () => 2, sameNumber, options), 1)
  assert.equal(reports.length, 1)
  assert.match(reports[0], /1 vs 2/)
})

test('a failing or silent shadow is logged, never thrown nor reported', async () => {
  const { reports, check: options } = check()
  const warn = mock.method(console, 'warn', () => undefined)
  try {
    assert.equal(await shadowed('count', async () => 1, async () => { throw new Error('locked') }, sameNumber, options), 1)
    assert.equal(await shadowed('count', async () => 1, () => { throw new Error('thrown before any promise') }, sameNumber, options), 1)
    assert.equal(await shadowed('count', async () => 1, async () => await new Promise<number>(() => undefined), sameNumber, options), 1)
  } finally {
    warn.mock.restore()
  }
  assert.equal(warn.mock.callCount(), 3)
  assert.deepEqual(reports, [])
})

test('a primary failure fails the call; a failed report does not', async () => {
  const { check: options } = check({ report: async () => { throw new Error('admin chat down') } })
  const error = mock.method(console, 'error', () => undefined)
  try {
    await assert.rejects(shadowed('count', async () => { throw new Error('primary down') }, async () => 1, sameNumber, options), /primary down/)
    assert.equal(await shadowed('count', async () => 1, async () => 2, sameNumber, options), 1)
  } finally {
    error.mock.restore()
  }
})
