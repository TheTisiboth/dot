import { type PanelUser, ROLES, type Role, SESSION_TTL_MS } from '#panel/domain/access'
import { type ChatMembership, type IdentityProvider, type LoginCheck, type SessionStore } from '#panel/ports'

interface PanelAccessDeps {
  provider: IdentityProvider;
  sessions: SessionStore;
  isChatMember: ChatMembership;
  /** The chat whose members hold each role. */
  roleChats: Record<Role, string>;
  /** An admin even outside the admin chat. */
  ownerTelegramId: string | undefined;
}

export type Authentication = { user: PanelUser } | { refused: 'unauthenticated' | 'forbidden' }

/** Signing in to the panel and checking each call: roles come from the chats, so leaving one ends what it gave. */
export const panelAccess = ({ provider, sessions, isChatMember, roleChats, ownerTelegramId }: PanelAccessDeps) => {
  const roleFor = async (telegramId: string): Promise<Role | undefined> => {
    if (telegramId === ownerTelegramId) return 'admin'
    for (const role of [...ROLES].reverse()) if (await isChatMember(roleChats[role], telegramId)) return role
    return undefined
  }

  return {
    startLogin: () => provider.start(),

    /** A session for the user the callback names, if they may use the panel. */
    async finishLogin(callbackUrl: URL, check: LoginCheck, now: Date): Promise<{ sessionId: string; expiresAt: Date } | { refused: 'forbidden' }> {
      const identity = await provider.finish(callbackUrl, check)
      if (!await roleFor(identity.telegramId)) return { refused: 'forbidden' }
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS)
      return { sessionId: await sessions.create({ ...identity, expiresAt }, now), expiresAt }
    },

    async authenticate(sessionId: string | undefined, now: Date): Promise<Authentication> {
      const session = sessionId === undefined ? undefined : await sessions.find(sessionId)
      if (!session || session.expiresAt <= now) return { refused: 'unauthenticated' }
      const role = await roleFor(session.telegramId)
      return role ? { user: { telegramId: session.telegramId, name: session.name, picture: session.picture, role } } : { refused: 'forbidden' }
    },

    signOut: (sessionId: string): Promise<void> => sessions.delete(sessionId)
  }
}

export type PanelAccess = ReturnType<typeof panelAccess>
