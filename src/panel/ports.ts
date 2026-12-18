import { type TeamSettings } from '#config/teamSettings'

/** What the login callback must bring back: checked against the provider's answer. */
export interface LoginCheck {
  state: string;
  codeVerifier: string;
}

/** The Telegram user a login names. */
export interface TelegramIdentity {
  telegramId: string;
  name: string;
  /** Their public Telegram username, when they have one. */
  username?: string;
  /** Their Telegram profile photo's URL, when Telegram shares one. */
  picture?: string;
}

/** Log in with Telegram (OpenID Connect, code flow with PKCE). */
export interface IdentityProvider {
  /** Where to send the browser, and what its callback must match. */
  start: () => Promise<{ url: URL; check: LoginCheck }>;
  /** The user the callback names, once its state and PKCE check out; throws otherwise. */
  finish: (callbackUrl: URL, check: LoginCheck) => Promise<TelegramIdentity>;
}

/** The Telegram user who opened the bot's Mini App, and what its link carried after `startapp=`; throws unless Telegram signed it lately. */
export type MiniAppLaunch = (initData: string, now: Date) => { identity: TelegramIdentity; startParam?: string }

interface Session extends TelegramIdentity {
  expiresAt: Date;
}

/** Panel sessions, kept in the database so a restart signs no one out (DOT-006). */
export interface SessionStore {
  /** Resolves to the new session's id, random and unguessable. Expired sessions are deleted on the way, and the user is remembered as a panel member. */
  create: (session: Session, now: Date) => Promise<string>;
  find: (id: string) => Promise<Session | undefined>;
  delete: (id: string) => Promise<void>;
}

/** Whether a Telegram user is a member of a chat, from the Bot API. Throws when Telegram cannot tell. */
export type ChatMembership = (chatId: string, telegramId: string) => Promise<boolean>

/** One write from the panel: who, what, the state before and after (JSON-serializable). */
interface AuditEntry {
  at: Date;
  user: { telegramId: string; name: string };
  action: string;
  before: unknown;
  after: unknown;
}

/** What was changed from the panel, kept in the database. */
export type AuditLog = (entry: AuditEntry) => Promise<void>

/** The team settings the bot runs with: `save` validates, stores, then serves them. */
export interface SettingsStore {
  current: () => TeamSettings;
  save: (next: TeamSettings) => Promise<void>;
}
