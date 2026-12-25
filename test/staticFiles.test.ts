import '#test/helpers/testEnv'
import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type AddressInfo } from 'node:net'
import { startHealthServer, type HealthDependencies } from '#adapters/http/server'
import { staticFiles } from '#adapters/http/staticFiles'

const unused = async () => { throw new Error('not probed here') }
const dependencies = { api: { getMe: unused, getChatMember: unused }, teamChatId: '-100', reader: { isConnected: () => true }, llm: { enabled: () => false, ping: unused }, database: { ping: async () => {} } } as unknown as HealthDependencies

const serve = async () => {
  mock.method(console, 'log', () => {})
  const outside = await mkdtemp(join(tmpdir(), 'panel-'))
  const root = join(outside, 'dist')
  await mkdir(join(root, 'assets'), { recursive: true })
  await writeFile(join(root, 'index.html'), '<div id="root"></div>')
  await writeFile(join(root, 'assets', 'index-abc.js'), 'console.log(1)')
  await writeFile(join(outside, 'secret.txt'), 'outside')
  const server = startHealthServer(dependencies, 0, 50, staticFiles(root), '127.0.0.1')
  await once(server, 'listening')
  return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }
}

afterEach(() => { mock.restoreAll() })

test('a built file is served with its type, fingerprinted assets cached for good, the page never', async () => {
  const { server, base } = await serve()
  try {
    const asset = await fetch(`${base}/assets/index-abc.js`)
    assert.equal(asset.headers.get('content-type'), 'text/javascript; charset=utf-8')
    assert.match(asset.headers.get('cache-control') ?? '', /immutable/)

    const page = await fetch(`${base}/`)
    assert.equal(await page.text(), '<div id="root"></div>')
    assert.equal(page.headers.get('cache-control'), 'no-cache')
    assert.equal(page.headers.get('content-security-policy'), 'frame-ancestors https://web.telegram.org')
  } finally { server.close() }
})

test('a deep link gets the page, so the router draws it; health still answers', async () => {
  const { server, base } = await serve()
  try {
    assert.equal(await (await fetch(`${base}/trainings/2027-06-09`)).text(), '<div id="root"></div>')
    assert.equal((await fetch(`${base}/health/database`)).status, 200)
  } finally { server.close() }
})

test('an asset of an older build is a 404, never the page in its place', async () => {
  const { server, base } = await serve()
  try {
    assert.equal((await fetch(`${base}/assets/index-old.js`)).status, 404)
  } finally { server.close() }
})

test('a path climbing out of the build gets the page, never the file outside', async () => {
  const { server, base } = await serve()
  try {
    for (const path of ['/..%2Fsecret.txt', '/%2e%2e/secret.txt', '/%E0%A4%A']) {
      assert.equal(await (await fetch(`${base}${path}`)).text(), '<div id="root"></div>', path)
    }
  } finally { server.close() }
})
