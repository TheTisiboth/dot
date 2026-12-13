import { DAY_MS } from '#shared/time'

/** Lowest first: each role comes with all those before it. */
export const ROLES = ['user', 'trainer', 'admin'] as const

export type Role = typeof ROLES[number]

/** Who is signed in to the panel. */
export interface PanelUser {
  telegramId: string;
  name: string;
  /** Every role they hold, the highest last: whether one may do something is whether it is in here. */
  roles: Role[];
}

export const SESSION_TTL_MS = 7 * DAY_MS
