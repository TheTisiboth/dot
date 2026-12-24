import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono, type Next } from 'hono'

const SAFETY = {
  'X-Content-Type-Options': 'nosniff',
  // No other page may show the panel in a frame, to trick a click on Cancel training. Telegram Web shows the Mini App in one: there the panel shows only a link to itself
  'Content-Security-Policy': 'frame-ancestors https://web.telegram.org'
}

/**
 * The panel's built files under `dir`; any other path gets its index.html, so a deep link loads its
 * page (the router draws the 404; a missing asset is a plain one), with `headTags` of that path in its head. Vite fingerprints `assets/`: those are cached for good.
 */
export const staticFiles = (dir: string, headTags?: (path: string) => Promise<string>): Hono => {
  const page = async (c: Context, next: Next) => {
    const index = await readFile(join(dir, 'index.html'), 'utf8').catch(() => undefined)
    if (index === undefined) return await next()
    // A file of an older build: the router reloads on a failed import, not on a page in its place
    if (c.req.path.startsWith('/assets/')) return c.notFound()
    const tags = await headTags?.(c.req.path)
    // A function: in a string, replace() would expand a `$&` someone typed in a name
    return c.html(tags ? index.replace('</head>', () => `${tags}</head>`) : index, 200, { ...SAFETY, 'Cache-Control': 'no-cache' })
  }
  return new Hono()
    // Not the bare file: the page gets the tags of its path
    .get('/', page)
    .use(serveStatic({
      root: dir,
      onFound: (_, c) => {
        for (const [name, value] of Object.entries(SAFETY)) c.header(name, value)
        c.header('Cache-Control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
      }
    }))
    .get('*', page)
}
