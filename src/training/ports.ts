import { type ChatTarget } from '../shared/chat'

/** Posts to one chat; each method resolves to the sent message's id. */
export interface ChatPoster {
  /** HTML; `fallback` is sent instead when the chat cannot parse it, so the message is not lost. */
  text: (html: string, options?: { replyTo?: number; fallback?: () => string }) => Promise<number>;
  /** Plain text: for content that may hold HTML characters. */
  plain: (text: string) => Promise<number>;
}

export type Messenger = (chat: ChatTarget) => ChatPoster

/** What the training jobs read back from the chat history, so a restart loses nothing. */
export interface TrainingHistory {
  getThumbsUpCount: (chatId: string, messageId: number) => Promise<number>;
  /** The training post, found again after a restart, when its id is no longer in memory. */
  findAnnouncement: (chatId: string, threadId: number | undefined, trainingAt: Date) => Promise<number | undefined>;
  /** Whether the bot already replied to the training post, so a restart cannot send a second attendance reminder. */
  hasBotReplyTo: (chatId: string, threadId: number | undefined, replyToId: number) => Promise<boolean>;
  /** Whether the bot already posted a message containing `needle` since `since`. */
  hasBotMessageContaining: (chatId: string, threadId: number | undefined, needle: string, since: Date) => Promise<boolean>;
}

/** Writes a message from a prompt. */
export interface TextWriter {
  /** The generated plain text, or null on any failure (the caller falls back to its template). */
  write: (label: string, prompt: string) => Promise<string | null>;
}

/** Runs `run` once at `at`, at once when `at` already passed, passing it the time it fired. Returns its cancel. */
export type Timer = (at: Date, run: (firedAt: Date) => void) => () => void
