import { type ChatTarget } from '#shared/chat'
import { type TrainingPost } from '#training/domain/posts'
import { type TrainingOverride } from '#training/domain/overrides'
import { type ExtraTraining } from '#training/domain/extraTraining'
import { type ArchivedAnnouncement, type AttendanceRecord } from '#training/domain/attendanceHistory'

/** Posts to one chat; each method resolves to the sent message's id. */
export interface ChatPoster {
  /** HTML; `fallback` is sent instead when the chat cannot parse it, so the message is not lost. */
  text: (html: string, options?: { replyTo?: number; fallback?: string }) => Promise<number>;
  /** Plain text: for content that may hold HTML characters. */
  plain: (text: string) => Promise<number>;
}

export type Messenger = (chat: ChatTarget) => ChatPoster

/** What the training jobs read back from the chat history, so a restart loses nothing. */
export interface TrainingHistory {
  getThumbsUpCount: (chat: ChatTarget, messageId: number) => Promise<number>;
  /** The training post, found again after a restart, when its id is no longer in memory. */
  findAnnouncement: (chat: ChatTarget, trainingAt: Date) => Promise<number | undefined>;
  /** Whether the attendance reminder for this announcement was sent, so a restart cannot send a second one. */
  hasAttendanceReminder: (chat: ChatTarget, announcementId: number) => Promise<boolean>;
  /** Whether a cancellation notice was sent since `since`, so a restart cannot send a second one. */
  hasCancellationNotice: (chat: ChatTarget, since: Date) => Promise<boolean>;
}

/** A training post the bot sent. */
export interface SentPost {
  trainingAt: Date;
  post: TrainingPost;
  messageId: number;
  sentAt: Date;
}

/** A member's latest reaction to a message: whether it holds 👍. */
interface Reaction {
  messageId: number;
  actor: string;
  thumbsUp: boolean;
}

/** The training posts kept in the database, written right after each send, and the reactions to them. */
export interface TrainingStore {
  /** With the actors who already gave it 👍, when it is read back from the chat: all in one write. */
  recordSent: (chat: ChatTarget, sent: SentPost, thumbsUpActors?: string[]) => Promise<void>;
  /** Keeps the actor's latest reaction when the message is a training post; others are ignored. */
  recordReaction: (chat: ChatTarget, reaction: Reaction) => Promise<void>;
  /** Deletes the rows of trainings (posts, reactions, overrides, extra trainings) scheduled before `cutoff`; resolves to how many posts. */
  deleteTrainingsBefore: (cutoff: Date) => Promise<number>;
  /** How many rows `deleteTrainingsBefore` would delete. */
  countTrainingsBefore: (cutoff: Date) => Promise<number>;
}

/** Admins' changes to single trainings: loaded at start, served from memory, written through. */
export interface OverrideStore {
  all: () => readonly TrainingOverride[];
  /** Replaces any override of the same training. */
  save: (override: TrainingOverride) => Promise<void>;
  remove: (trainingAt: Date) => Promise<void>;
}

/** Trainings added to the weekly ones: loaded at start, served from memory, written through. */
export interface ExtraTrainingStore {
  all: () => readonly ExtraTraining[];
  add: (extra: ExtraTraining) => Promise<void>;
}

/** Past trainings' attendance, kept without expiry for the charts. */
export interface AttendanceStore {
  isEmpty: () => Promise<boolean>;
  /** Writes the records of trainings that have none yet; resolves to how many it wrote. */
  record: (records: AttendanceRecord[]) => Promise<number>;
  /** The trainings announced in `teamChat`, scheduled up to `before`, with no record yet, with their 👍. */
  unrecorded: (teamChat: ChatTarget, before: Date) => Promise<Array<{ trainingAt: Date; thumbsUp: number }>>;
  /** The recorded trainings since `since`, not cancelled, whose announcement in `teamChat` is not stored, oldest first. */
  withoutAnnouncement: (teamChat: ChatTarget, since: Date) => Promise<Date[]>;
  /** Every record, oldest first. */
  all: () => Promise<AttendanceRecord[]>;
  /** Whether the member gave 👍, by training start in ms; none for a training whose announcement is purged or was never stored. */
  joinedBy: (teamChat: ChatTarget, telegramId: string) => Promise<Map<number, boolean>>;
}

/** The team chat read back, to fill what the attendance history lacks. */
export interface AttendanceArchive {
  /** Every training announcement in the chat, newest first. */
  getAnnouncements: (chat: ChatTarget) => Promise<ArchivedAnnouncement[]>;
  /** Who gave 👍 to a message, as the actors of the stored reactions. */
  getThumbsUpActors: (chat: ChatTarget, messageId: number) => Promise<string[]>;
}

/** Writes a message from a prompt. */
export interface TextWriter {
  /** The generated plain text, or null on any failure (the caller falls back to its template). */
  write: (label: string, prompt: string) => Promise<string | null>;
}

/** Runs `run` once at `at`, at once when `at` already passed, passing it the time it fired. Returns its cancel. */
export type Timer = (at: Date, run: (firedAt: Date) => void) => () => void
