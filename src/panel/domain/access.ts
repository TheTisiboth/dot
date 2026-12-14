import { DAY_MS } from '#shared/time'

/** Lowest first: each role comes with all those before it. */
export const ROLES = ['user', 'trainer', 'admin'] as const

export type Role = typeof ROLES[number]

/** Who is signed in to the panel. */
export interface PanelUser {
  telegramId: string;
  name: string;
  /** Their Telegram profile photo's URL, when Telegram shares one. */
  picture?: string;
  /** The highest they hold, or a guest's. What it lets them do: `application/permissions.ts`. */
  role: Role | 'guest';
}

/** Whoever came by the guest link: nobody on Telegram, and nothing they do is stored under this id. */
export const GUEST: PanelUser = { telegramId: 'guest', name: 'Visitor', role: 'guest' }

export const SESSION_TTL_MS = 7 * DAY_MS
