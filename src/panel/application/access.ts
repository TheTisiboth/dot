import { createHash, timingSafeEqual } from 'node:crypto'
import { GUEST, type PanelUser, ROLES, type Role, SESSION_TTL_MS } from '#panel/domain/access'
import { type ChatMembership, type IdentityProvider, type LoginCheck, type MiniAppLaunch, type SessionStore, type TelegramIdentity } from '#panel/ports'

interface PanelAccessDeps {
  provider: IdentityProvider;
  miniApp: MiniAppLaunch;
  sessions: SessionStore;
  isChatMember: ChatMembership;
  /** The chat whose members hold each role. */
  roleChats: Record<Role, string>;
  /** An admin even outside the admin chat. */
  ownerTelegramId: string | undefined;
  /** What the guest link holds; no guests without it. */
  guestKey: string | undefined;
}

export type Authentication = { user: PanelUser } | { refused: 'unauthenticated' | 'forbidden' }

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Signing in to the panel and checking each call: roles come from the chats, so leaving one ends what it gave. */
export const panelAccess = ({ provider, miniApp, sessions, isChatMember, roleChats, ownerTelegramId, guestKey }: PanelAccessDeps) => {
  const roleFor = async (telegramId: string): Promise<Role | undefined> => {
    if (telegramId === ownerTelegramId) return 'admin'
    for (const role of [...ROLES].reverse()) if (await isChatMember(roleChats[role], telegramId)) return role
    return undefined
  }

  const member = async (sessionId: string | undefined, now: Date): Promise<Authentication> => {
    const session = sessionId === undefined ? undefined : await sessions.find(sessionId)
    if (!session || session.expiresAt <= now) return { refused: 'unauthenticated' }
    const role = await roleFor(session.telegramId)
    return role ? { user: { telegramId: session.telegramId, name: session.name, picture: session.picture, role } } : { refused: 'forbidden' }
  }

  // Digests have the same length, which the constant-time comparison needs
  const isGuestKey = (key: string | undefined): boolean => guestKey !== undefined && key !== undefined && timingSafeEqual(digest(key), digest(guestKey))

  const expiryFrom = (now: Date) => new Date(now.getTime() + SESSION_TTL_MS)

  const sessionFor = async (identity: TelegramIdentity, now: Date): Promise<{ sessionId: string; expiresAt: Date } | { refused: 'forbidden' }> => {
    if (!await roleFor(identity.telegramId)) return { refused: 'forbidden' }
    const expiresAt = expiryFrom(now)
    return { sessionId: await sessions.create({ ...identity, expiresAt }, now), expiresAt }
  }

  return {
    startLogin: () => provider.start(),

    /** A session for the user the callback names, if they may use the panel. */
    finishLogin: async (callbackUrl: URL, check: LoginCheck, now: Date) => await sessionFor(await provider.finish(callbackUrl, check), now),

    /** A session for the user who opened the Mini App, if they may use the panel, and what its link carried. */
    async enterFromMiniApp(initData: string, now: Date) {
      const { identity, startParam } = miniApp(initData, now)
      return { ...await sessionFor(identity, now), startParam }
    },

    /** Until when the browser may keep the guest link's key, if it is the right one. */
    enterAsGuest: (key: string, now: Date): { expiresAt: Date } | { refused: 'forbidden' } => isGuestKey(key) ? { expiresAt: expiryFrom(now) } : { refused: 'forbidden' },

    /** A member keeps their role even with a guest key; the key is checked at each call, so changing it ends every guest's access. */
    async authenticate(credentials: { sessionId?: string; guestKey?: string }, now: Date): Promise<Authentication> {
      const authentication = await member(credentials.sessionId, now)
      return 'refused' in authentication && isGuestKey(credentials.guestKey) ? { user: GUEST } : authentication
    },

    signOut: (sessionId: string): Promise<void> => sessions.delete(sessionId)
  }
}

export type PanelAccess = ReturnType<typeof panelAccess>
