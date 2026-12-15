import { type ChatTarget } from '#shared/chat'
import { type BankQuestion, type QuizMode } from '#quiz/domain/question'
import { type QuizFlag } from '#quiz/domain/flag'
import { type PollVotes, type QuizVotes } from '#quiz/domain/votes'
import { type Editor, type QuizChange, type QuizChangeRequest, type StoredQuestion } from '#quiz/domain/edits'

/** Rows of buttons under a message; a tap sends its callback data back to the bot. */
export interface Buttons {
  inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
}

/** A poll as sent: Telegram names it by `pollId` alone when it pushes its votes. */
export interface SentPoll {
  messageId: number;
  pollId: string;
}

/** Posts to one chat; each method but `poll` resolves to the sent message's id. */
interface ChatPoster {
  text: (html: string, options?: { replyTo?: number; linkPreview?: boolean; buttons?: Buttons }) => Promise<number>;
  /** Plain text: for content that may hold HTML characters. */
  plain: (text: string, options?: { replyTo?: number }) => Promise<number>;
  /** A local image; the caption is HTML. */
  photo: (path: string, options?: { caption?: string; spoiler?: boolean; replyTo?: number; buttons?: Buttons }) => Promise<number>;
  /** Anonymous quiz-type poll: each voter sees the right option as soon as they vote. */
  poll: (question: string, options: string[], quiz: { correctOptionId: number; replyTo?: number; buttons?: Buttons }) => Promise<SentPoll>;
}

export type Messenger = (chat: ChatTarget) => ChatPoster

/** Reads the votes of a poll the bot posted, which ends up with `buttons` under it. Throws when it cannot read them. */
export type VotesReader = (chat: ChatTarget, messageId: number, buttons: Buttons) => Promise<PollVotes>

export interface LatestQuiz {
  messageId: number;
  questionId: string;
  postedAt: Date;
  answered: boolean;
}

/** The chat history is the quiz memory: what was asked, and whether the latest was answered. */
export interface QuizHistory {
  /** Ids of the quiz questions already posted, newest first. */
  getAskedQuizIds: (chat: ChatTarget) => Promise<string[]>;
  /** The newest quiz poll, and whether the bot already replied to it (the answer). */
  getLatestQuiz: (chat: ChatTarget) => Promise<LatestQuiz | undefined>;
}

/** A quiz poll posted to a rules chat, when the answer followed it, and its votes. */
export interface PostedQuiz {
  messageId: number;
  questionId: string;
  postedAt: Date;
  answeredAt?: Date;
  /** Missing for a poll from before the bot kept it: its votes cannot be matched. */
  pollId?: string;
  votes?: QuizVotes;
}

/** The rules chat's own record of its quiz polls (MTProto): read once, to fill the database. */
export interface QuizArchive {
  /** Every quiz poll of the chat, newest first. */
  getPostedQuizzes: (chat: ChatTarget) => Promise<PostedQuiz[]>;
}

/** The quiz posts kept in the database, written as the bot posts and answers. */
export interface QuizStore {
  recordPost: (chat: ChatTarget, post: Omit<PostedQuiz, 'answeredAt' | 'votes'>) => Promise<void>;
  /** Stamps the answer's time on the poll's row. */
  recordAnswer: (chat: ChatTarget, quizMessageId: number, answeredAt: Date) => Promise<void>;
  /** Replaces the poll's votes; nothing for a poll the bot did not keep, like a practice one. */
  recordVotes: (votes: PollVotes) => Promise<void>;
  /** Writes the votes read for a post with its poll's id, so that later votes find it. */
  recordPoll: (chat: ChatTarget, messageId: number, votes: PollVotes) => Promise<void>;
  /** Whether the chat has no post yet: its past posts are still to import. */
  isEmpty: (chat: ChatTarget) => Promise<boolean>;
  /** Writes posts from before the database; nothing once the chat has posts. Resolves to how many it wrote. */
  importPosts: (chat: ChatTarget, posts: PostedQuiz[]) => Promise<number>;
  /** Every quiz posted to the chat, newest first. */
  posts: (chat: ChatTarget) => Promise<PostedQuiz[]>;
}

/** The question bank, kept in the database. */
export interface QuizBank {
  /** The questions the quiz picks from: archived ones left out. */
  all: () => Promise<BankQuestion[]>;
  /** Every question, archived ones too. */
  stored: () => Promise<StoredQuestion[]>;
  /** Any question, archived too: posted ones keep their answer. */
  find: (id: string) => Promise<BankQuestion | undefined>;
}

/** What a change did: the question before it (none for a create), or why it did not apply. */
export type Applied = { before: StoredQuestion | undefined } | { refused: 'stale' | 'taken' | 'missing' | 'closed' }

/** The bank's writes and the change requests, in the database. */
export interface QuizChangeStore {
  stored: (id: string) => Promise<StoredQuestion | undefined>;
  /** Writes `change` if the question is still at its base version (a create: if the id is free), bumping the version and deleting the question's flags. */
  apply: (change: QuizChange) => Promise<Applied>;
  request: (change: QuizChange, requester: Editor, at: Date) => Promise<QuizChangeRequest>;
  /** Newest first. */
  requests: () => Promise<QuizChangeRequest[]>;
  /** Applies a pending request and closes it, in one transaction; a stale one is rejected instead, one no longer pending refused. */
  approve: (id: number, reviewer: Editor, at: Date) => Promise<Applied & { request?: QuizChangeRequest }>;
  /** Closes a pending request unapplied; false if it is not pending. */
  reject: (id: number, reviewer: Editor, reason: string, at: Date) => Promise<boolean>;
}

/** The players' flags, each kept until its question changes. */
export interface QuizFlagStore {
  /** One per person and question: flagging again replaces the reason. */
  record: (flag: QuizFlag, telegramId: string) => Promise<void>;
  /** Every flag, newest first. */
  flags: () => Promise<QuizFlag[]>;
}

/** What the quiz needs to know of the next training. */
export interface NextTraining {
  /** The rules its questions are asked for. */
  mode: () => QuizMode;
}

/** Runs `run` once at `at`, at once when `at` already passed, passing it the time it fired. Returns its cancel. */
export type Timer = (at: Date, run: (firedAt: Date) => void) => () => void
