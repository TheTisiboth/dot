import { DAY_MS } from '#shared/time'

export type Role = 'admin' | 'owner'

/** Who is signed in to the panel. */
export interface PanelUser {
  telegramId: string;
  name: string;
  role: Role;
}

export const SESSION_TTL_MS = 7 * DAY_MS

/** The owner, who approves quiz edits, gets in even outside the admin chat; any other member is an admin; anyone else, nothing. */
export const roleOf = (telegramId: string, isAdminChatMember: boolean, ownerTelegramId: string | undefined): Role | undefined => {
  if (telegramId === ownerTelegramId) return 'owner'
  return isAdminChatMember ? 'admin' : undefined
}
