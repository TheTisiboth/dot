import type { IncomingMessage, ServerResponse } from 'node:http'
import { ORPCError, onError } from '@orpc/server'
import { RPCHandler } from '@orpc/server/node'
import { type PanelAccess } from '#panel/application/access'
import { type LoginCheck } from '#panel/ports'
import { log } from '#shared/logger'
import { type ApiDeps, apiRouter } from './router'

const SESSION_COOKIE = 'dot_session'
const LOGIN_COOKIE = 'dot_login'
const GUEST_COOKIE = 'dot_guest'
// Long enough to tap through Telegram's consent screen
const LOGIN_TTL_S = 10 * 60

const OWN_COOKIES = [SESSION_COOKIE, LOGIN_COOKIE, GUEST_COOKIE]

/** The panel's own cookies: another app's on the same domain may not even decode. */
const cookiesOf = (req: IncomingMessage): Map<string, string> => new Map(
  (req.headers.cookie ?? '').split(';').flatMap(pair => {
    const at = pair.indexOf('=')
    const name = pair.slice(0, at).trim()
    return OWN_COOKIES.includes(name) ? [[name, decodeURIComponent(pair.slice(at + 1).trim())] as const] : []
  })
)

// Lax: the callback is a top-level redirect from Telegram, which a Strict cookie would miss
const cookie = (name: string, value: string, maxAgeS: number, path = '/') =>
  `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAgeS}; HttpOnly; Secure; SameSite=Lax`

const secondsUntil = (at: Date) => Math.floor((at.getTime() - Date.now()) / 1000)

/** The login under way, and the page it was started from. */
const parseLogin = (raw: string | undefined): { check: LoginCheck; returnTo: string } | undefined => {
  const [state, codeVerifier, ...returnTo] = raw?.split('.') ?? []
  return state && codeVerifier ? { check: { state, codeVerifier }, returnTo: returnTo.join('.') } : undefined
}

/** Absolute, and on the panel only: a crafted login link must not send anyone to another site. */
const pageAt = (returnTo: string, panelUrl: URL): string => {
  const url = URL.canParse(returnTo, panelUrl) ? new URL(returnTo, panelUrl) : panelUrl
  return (url.origin === panelUrl.origin ? url : panelUrl).href
}

const queryOf = (req: IncomingMessage) => new URLSearchParams(req.url?.split('?')[1])

const redirect = (res: ServerResponse, location: string, cookies: string[] = []) => {
  res.writeHead(302, { 'Location': location, 'Set-Cookie': cookies }).end()
}

const page = (res: ServerResponse, code: number, text: string) => {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text)
}

/**
 * The panel's routes on the bot's HTTP server: `/auth/login?to=<page>`, `/auth/callback`, `/auth/guest?key=<key>`,
 * `/auth/logout`, and the API under `/rpc` (401 without a live session, 403 for a user in none of the chats, or without the permission,
 * or for a call from a page on another origin).
 * Resolves to false for any other path.
 */
export const panelRoutes = (access: PanelAccess, panelUrl: URL, deps: ApiDeps) => {
  const rpc = new RPCHandler(apiRouter(deps), {
    // Refusals are the caller's to read; anything else would only be a 500 nobody hears of
    interceptors: [onError(error => { if (!(error instanceof ORPCError)) log.error('Panel API', error) })]
  })

  const callApi = async (req: IncomingMessage, res: ServerResponse) => {
    // SameSite=Lax still sends the cookie from a sibling subdomain: a browser names the calling page, which must be the panel
    const { origin } = req.headers
    if (origin !== undefined && origin !== panelUrl.origin) {
      log.warn('Panel API', `call from ${origin} refused: only ${panelUrl.origin} (PANEL_URL) may call it`)
      page(res, 403, 'Only the panel may call its API.')
      return
    }
    const cookies = cookiesOf(req)
    const authentication = await access.authenticate({ sessionId: cookies.get(SESSION_COOKIE), guestKey: cookies.get(GUEST_COOKIE) }, new Date())
    const { matched } = await rpc.handle(req, res, { prefix: '/rpc', context: { authentication } })
    if (!matched) page(res, 404, 'Not found')
  }

  return async (req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> => {
    switch (path) {
      case '/auth/login': {
        const { url, check } = await access.startLogin()
        const returnTo = queryOf(req).get('to') ?? '/'
        redirect(res, url.href, [cookie(LOGIN_COOKIE, `${check.state}.${check.codeVerifier}.${returnTo}`, LOGIN_TTL_S, '/auth')])
        return true
      }
      case '/auth/callback': {
        const login = parseLogin(cookiesOf(req).get(LOGIN_COOKIE))
        const clearLogin = cookie(LOGIN_COOKIE, '', 0, '/auth')
        try {
          if (!login) throw new Error('no login in progress in this browser')
          const result = await access.finishLogin(new URL(req.url ?? '', panelUrl), login.check, new Date())
          if ('refused' in result) {
            res.setHeader('Set-Cookie', clearLogin)
            page(res, 403, 'Only members of the team chat can use the panel.')
            return true
          }
          redirect(res, pageAt(login.returnTo, panelUrl), [clearLogin, cookie(SESSION_COOKIE, result.sessionId, secondsUntil(result.expiresAt))])
        } catch (error) {
          log.error('Panel login callback', error)
          res.setHeader('Set-Cookie', clearLogin)
          page(res, 400, 'Login failed. Go back to the panel and try again.')
        }
        return true
      }
      case '/auth/guest': {
        const key = queryOf(req).get('key') ?? ''
        const result = access.enterAsGuest(key, new Date())
        if ('refused' in result) page(res, 403, 'This guest link does not work. Ask the team for a new one.')
        else redirect(res, '/', [cookie(GUEST_COOKIE, key, secondsUntil(result.expiresAt))])
        return true
      }
      case '/auth/logout': {
        const id = cookiesOf(req).get(SESSION_COOKIE)
        if (id) await access.signOut(id)
        redirect(res, '/', [cookie(SESSION_COOKIE, '', 0), cookie(GUEST_COOKIE, '', 0)])
        return true
      }
    }
    if (path !== '/rpc' && !path.startsWith('/rpc/')) return false
    await callApi(req, res)
    return true
  }
}
