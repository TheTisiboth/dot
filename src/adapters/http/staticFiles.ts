import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { type Routes } from './server'

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
}

const decoded = (path: string): string | undefined => {
  try {
    return decodeURIComponent(path)
  } catch {
    return undefined
  }
}

/**
 * The panel's built files under `dir`; any other path gets its index.html, so a deep link loads its
 * page (the router draws the 404). Vite fingerprints `assets/`: those are cached for good.
 */
export const staticFiles = (dir: string): Routes => {
  const root = resolve(dir)
  const read = (file: string) => readFile(file).then(body => ({ body, file }), () => undefined)

  return async (req, res, path) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false
    const wanted = decoded(path)
    const file = wanted === undefined ? undefined : join(root, wanted)
    const found = (file?.startsWith(root + sep) ? await read(file) : undefined) ?? await read(join(root, 'index.html'))
    if (!found) return false

    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extname(found.file)] ?? 'application/octet-stream',
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      // No other page may show the panel in a frame, to trick a click on Cancel training
      'Content-Security-Policy': "frame-ancestors 'none'"
    })
    res.end(req.method === 'HEAD' ? undefined : found.body)
    return true
  }
}
