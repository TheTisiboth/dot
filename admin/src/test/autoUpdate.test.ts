import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { updateOnReturn } from '@/app/autoUpdate'

const reload = vi.fn()
const pageOf = (entry: string) => `<head><script type="module" crossorigin src="/assets/${entry}.js"></script></head>`

/** Back on the panel, while the bot answers `answer`. */
const comeBack = async (answer: () => Promise<Response>) => {
  const fetch = vi.fn(answer)
  vi.stubGlobal('fetch', fetch)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(fetch).toHaveBeenCalledOnce()
  await new Promise(resolve => { setTimeout(resolve) })
}

beforeAll(() => { updateOnReturn(reload) })
beforeEach(() => {
  const script = document.createElement('script')
  script.type = 'module'
  script.setAttribute('src', '/assets/index-old.js')
  document.head.replaceChildren(script)
})
afterEach(() => { vi.unstubAllGlobals(); reload.mockClear(); document.body.replaceChildren() })

test('back on the panel after a deploy, it reloads', async () => {
  await comeBack(async () => new Response(pageOf('index-new')))
  expect(reload).toHaveBeenCalledOnce()
})

test('the same version, a restarting bot or no network reload nothing', async () => {
  await comeBack(async () => new Response(pageOf('index-old')))
  await comeBack(async () => new Response(pageOf('index-new'), { status: 502 }))
  await comeBack(async () => new Response('Restarting'))
  await comeBack(async () => { throw new TypeError('Failed to fetch') })
  expect(reload).not.toHaveBeenCalled()
})

test('an open form keeps what is typed: the update waits for a return without one', async () => {
  document.body.append(document.createElement('form'))
  await comeBack(async () => new Response(pageOf('index-new')))
  expect(reload).not.toHaveBeenCalled()

  document.body.replaceChildren()
  await comeBack(async () => new Response(pageOf('index-new')))
  expect(reload).toHaveBeenCalledOnce()
})
