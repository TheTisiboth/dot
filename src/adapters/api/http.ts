import { ORPCError, onError } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { type Context, Hono } from 'hono'
import { type CookieOptions } from 'hono/utils/cookie'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { type PanelAccess } from '#panel/application/access'
import { type LoginCheck } from '#panel/ports'
import { log } from '#shared/logger'
import { type Tactics } from '#tactic/application/tactics'
import { type TacticFiles } from '#tactic/ports'
import { fileRoutes } from '#adapters/api/files'
import { type ApiDeps, apiRouter } from '#adapters/api/router'

const SESSION_COOKIE = 'dot_session'
const LOGIN_COOKIE = 'dot_login'
const GUEST_COOKIE = 'dot_guest'
// Long enough to tap through Telegram's consent screen
const LOGIN_TTL_S = 10 * 60
// What Telegram takes after `startapp=`: letters, digits, _ and -, which base64url keeps to
const START_PARAM_MAX_LENGTH = 512

// Lax: the callback is a top-level redirect from Telegram, which a Strict cookie would miss
const COOKIE: CookieOptions = { httpOnly: true, secure: true, sameSite: 'Lax' }
const LOGIN: CookieOptions = { ...COOKIE, path: '/auth' }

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

/**
 * The panel's routes on the bot's HTTP server: `/auth/login?to=<page>`, `/auth/callback`, `/auth/telegram-app` (GET `?to=<page>` opens
 * the page in the bot's Mini App, POST its launch data logs in there), `/auth/guest?key=<key>`, `/auth/logout`, and the API under `/rpc`
 * (401 without a live session, 403 for a user in none of the chats, or without the permission, or for a call from a page on another origin).
 * `/files` holds the uploads of the tactics (files.ts).
 * `botUsername` names the bot whose Mini App is the panel.
 */
export const panelRoutes = (access: PanelAccess, panelUrl: URL, botUsername: () => string | undefined, deps: ApiDeps & { tacticFiles: TacticFiles; tactics: Pick<Tactics, 'isCover'> }): Hono => {
  const rpc = new RPCHandler(apiRouter(deps), {
    // Refusals are the caller's to read; anything else would only be a 500 nobody hears of
    interceptors: [onError(error => { if (!(error instanceof ORPCError)) log.error('Panel API', error) })]
  })
  // SameSite=Lax still sends the cookie from a sibling subdomain: a browser names the calling page, which must be the panel
  const fromElsewhere = (c: Context, what: string) => {
    const origin = c.req.header('origin')
    if (origin === undefined || origin === panelUrl.origin) return undefined
    log.warn(what, `call from ${origin} refused: only ${panelUrl.origin} (PANEL_URL) may call it`)
    return c.text('Only the panel may call its API.', 403)
  }

  const callerOf = (c: Context) => access.authenticate({ sessionId: getCookie(c, SESSION_COOKIE), guestKey: getCookie(c, GUEST_COOKIE) }, new Date())

  return new Hono()
    .route('/files', fileRoutes({ files: deps.tacticFiles, isPublic: deps.tactics.isCover, callerOf, refuseElsewhere: c => fromElsewhere(c, 'Panel upload') }))
    .all('/auth/login', async c => {
      const { url, check } = await access.startLogin()
      setCookie(c, LOGIN_COOKIE, `${check.state}.${check.codeVerifier}.${c.req.query('to') ?? '/'}`, { ...LOGIN, maxAge: LOGIN_TTL_S })
      return c.redirect(url.href)
    })
    .all('/auth/callback', async c => {
      const login = parseLogin(getCookie(c, LOGIN_COOKIE))
      deleteCookie(c, LOGIN_COOKIE, LOGIN)
      try {
        if (!login) throw new Error('no login in progress in this browser')
        // On the panel's address: behind the proxy, the request's own is not the one Telegram redirected to
        const { pathname, search } = new URL(c.req.url)
        const result = await access.finishLogin(new URL(`${pathname}${search}`, panelUrl), login.check, new Date())
        if ('refused' in result) return c.text('Only members of the team chat can use the panel.', 403)
        setCookie(c, SESSION_COOKIE, result.sessionId, { ...COOKIE, maxAge: secondsUntil(result.expiresAt) })
        return c.redirect(pageAt(login.returnTo, panelUrl))
      } catch (error) {
        log.error('Panel login callback', error)
        return c.text('Login failed. Go back to the panel and try again.', 400)
      }
    })
    .get('/auth/telegram-app', c => {
      const to = c.req.query('to') ?? '/'
      const username = botUsername()
      // Telegram gives every bot a username, but its types do not promise one
      if (username === undefined) return c.redirect(`/auth/login?to=${encodeURIComponent(to)}`)
      const page = Buffer.from(to).toString('base64url')
      const link = new URL(`https://t.me/${username}`)
      link.searchParams.set('startapp', page.length <= START_PARAM_MAX_LENGTH ? page : '')
      return c.redirect(link.href)
    })
    .post('/auth/telegram-app', async c => {
      const refusal = fromElsewhere(c, 'Panel Mini App login')
      if (refusal) return refusal
      try {
        const { startParam, ...result } = await access.enterFromMiniApp(await c.req.text(), new Date())
        if ('refused' in result) return c.text('Only members of the team chat can use the panel.', 403)
        setCookie(c, SESSION_COOKIE, result.sessionId, { ...COOKIE, maxAge: secondsUntil(result.expiresAt) })
        return c.json({ to: pageAt(Buffer.from(startParam ?? '', 'base64url').toString() || '/', panelUrl) })
      } catch (error) {
        log.error('Panel Mini App login', error)
        return c.text('Login failed. Close the panel and open it again.', 400)
      }
    })
    .all('/auth/guest', c => {
      const key = c.req.query('key') ?? ''
      const result = access.enterAsGuest(key, new Date())
      if ('refused' in result) return c.text('This guest link does not work. Ask the team for a new one.', 403)
      setCookie(c, GUEST_COOKIE, key, { ...COOKIE, maxAge: secondsUntil(result.expiresAt) })
      return c.redirect('/')
    })
    .all('/auth/logout', async c => {
      const id = getCookie(c, SESSION_COOKIE)
      if (id) await access.signOut(id)
      deleteCookie(c, SESSION_COOKIE, COOKIE)
      deleteCookie(c, GUEST_COOKIE, COOKIE)
      return c.redirect('/')
    })
    .all('/rpc/*', async c => {
      const refusal = fromElsewhere(c, 'Panel API')
      if (refusal) return refusal
      const authentication = await callerOf(c)
      const { matched, response } = await rpc.handle(c.req.raw, { prefix: '/rpc', context: { authentication } })
      return matched ? response : c.text('Not found', 404)
    })
}
