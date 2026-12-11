import type { IncomingMessage, ServerResponse } from 'node:http'
import { RPCHandler } from '@orpc/server/node'
import { type PanelAccess } from '#panel/application/access'
import { type LoginCheck } from '#panel/ports'
import { log } from '#shared/logger'
import { router } from './router'

const SESSION_COOKIE = 'dot_session'
const LOGIN_COOKIE = 'dot_login'
// Long enough to tap through Telegram's consent screen
const LOGIN_TTL_S = 10 * 60

const cookiesOf = (req: IncomingMessage): Map<string, string> => new Map(
  (req.headers.cookie ?? '').split(';').flatMap(pair => {
    const at = pair.indexOf('=')
    return at > 0 ? [[pair.slice(0, at).trim(), decodeURIComponent(pair.slice(at + 1).trim())] as const] : []
  })
)

// Lax: the callback is a top-level redirect from Telegram, which a Strict cookie would miss
const cookie = (name: string, value: string, maxAgeS: number, path = '/') =>
  `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAgeS}; HttpOnly; Secure; SameSite=Lax`

const parseLoginCheck = (raw: string | undefined): LoginCheck | undefined => {
  const [state, codeVerifier] = raw?.split('.') ?? []
  return state && codeVerifier ? { state, codeVerifier } : undefined
}

const redirect = (res: ServerResponse, location: string, cookies: string[] = []) => {
  res.writeHead(302, { 'Location': location, 'Set-Cookie': cookies }).end()
}

const page = (res: ServerResponse, code: number, text: string) => {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text)
}

/**
 * The panel's routes on the bot's HTTP server: `/auth/login`, `/auth/callback`, `/auth/logout`, and
 * the API under `/rpc`, which answers 401 without a live session and 403 to a user no longer in the
 * admin chat. Resolves to false for any other path.
 */
export const panelRoutes = (access: PanelAccess, panelUrl: URL) => {
  const rpc = new RPCHandler(router)
  const sessionCookie = (req: IncomingMessage) => cookiesOf(req).get(SESSION_COOKIE)

  return async (req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> => {
    switch (path) {
      case '/auth/login': {
        const { url, check } = await access.startLogin()
        redirect(res, url.href, [cookie(LOGIN_COOKIE, `${check.state}.${check.codeVerifier}`, LOGIN_TTL_S, '/auth')])
        return true
      }
      case '/auth/callback': {
        const check = parseLoginCheck(cookiesOf(req).get(LOGIN_COOKIE))
        const clearLogin = cookie(LOGIN_COOKIE, '', 0, '/auth')
        try {
          if (!check) throw new Error('no login in progress in this browser')
          const result = await access.finishLogin(new URL(req.url ?? '', panelUrl), check, new Date())
          if ('refused' in result) {
            res.setHeader('Set-Cookie', clearLogin)
            page(res, 403, 'Only members of the admin chat can use the panel.')
            return true
          }
          redirect(res, '/', [clearLogin, cookie(SESSION_COOKIE, result.sessionId, Math.floor((result.expiresAt.getTime() - Date.now()) / 1000))])
        } catch (error) {
          log.error('Panel login callback', error)
          res.setHeader('Set-Cookie', clearLogin)
          page(res, 400, 'Login failed. Go back to the panel and try again.')
        }
        return true
      }
      case '/auth/logout': {
        const id = sessionCookie(req)
        if (id) await access.signOut(id)
        redirect(res, '/', [cookie(SESSION_COOKIE, '', 0)])
        return true
      }
    }
    if (path !== '/rpc' && !path.startsWith('/rpc/')) return false

    const authentication = await access.authenticate(sessionCookie(req), new Date())
    if ('refused' in authentication) {
      page(res, authentication.refused === 'unauthenticated' ? 401 : 403, authentication.refused)
      return true
    }
    const { matched } = await rpc.handle(req, res, { prefix: '/rpc', context: { user: authentication.user } })
    if (!matched) page(res, 404, 'Not found')
    return true
  }
}
