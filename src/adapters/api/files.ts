import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono } from 'hono'
import { type Authentication } from '#panel/application/access'
import { can, readsOnly } from '#panel/application/permissions'
import { errorMessage, log } from '#shared/logger'
import { type TacticFiles } from '#tactic/ports'
import { UPLOAD_MAX_MB } from '#adapters/api/contract'

interface FileRoutesDeps {
  files: TacticFiles;
  /** Whether anyone may see it, logged in or not. */
  isPublic: (file: string) => Promise<boolean>;
  callerOf: (c: Context) => Promise<Authentication>;
  /** The answer to a call from a page on another origin; undefined for one of the panel's. */
  refuseElsewhere: (c: Context) => Response | undefined;
}

/** The tactics' uploads, apart from oRPC, which would hold a whole video in memory: `POST /` takes one as the body, `GET /<name>` serves it, a guest included, a public one to anyone. */
export const fileRoutes = ({ files, isPublic, callerOf, refuseElsewhere }: FileRoutesDeps): Hono => new Hono()
  .post('/', async c => {
    const refusal = refuseElsewhere(c)
    if (refusal) return refusal
    const caller = await callerOf(c)
    if ('refused' in caller) return c.text('Your login has expired: reload the page and log in again', 401)
    if (!can(caller.user, 'usePanel') || readsOnly(caller.user)) return c.text('Only the team can upload', 403)
    if (!c.req.raw.body) return c.text('This file is empty', 400)
    try {
      const saved = await files.save(c.req.raw.body, c.req.header('content-type') ?? '')
      if ('file' in saved) return c.text(saved.file)
      return saved.refused === 'type'
        ? c.text('This file does not work here: only JPG, PNG, WebP or GIF pictures, and MP4 or WebM videos.', 415)
        : c.text(`This file is too big: at most ${UPLOAD_MAX_MB} MB.`, 413)
    } catch (error) {
      log.warn('Tactic upload', errorMessage(error))
      return c.text('The upload did not finish: try again.', 500)
    }
  })
  .get('/:name{[\\da-f-]{36}\\.\\w+}', async (c, next) => {
    if ('refused' in await callerOf(c) && !await isPublic(c.req.param('name'))) return c.text('Log in to the panel first', 401)
    // In parts when asked: Safari plays a video no other way
    return await serveStatic({
      root: files.dir,
      path: c.req.param('name'),
      onFound: () => {
        c.header('X-Content-Type-Options', 'nosniff')
        c.header('Content-Security-Policy', 'default-src \'none\'')
        // A name is never given twice; private: behind the login
        c.header('Cache-Control', 'private, max-age=31536000, immutable')
        c.header('Accept-Ranges', 'bytes')
      }
    })(c, next)
  })
  // Never the panel's page, which answers any other path
  .all('*', c => c.text('Not found', 404))
