import { type ChatTarget } from '#shared/chat'
import { type BankQuestion, type QuizMode } from '#quiz/domain/question'

/** Rows of buttons under a message; a tap sends its callback data back to the bot. */
export interface Buttons {
  inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
}

/** Posts to one chat; each method resolves to the sent message's id. */
interface ChatPoster {
  text: (html: string, options?: { replyTo?: number; linkPreview?: boolean; buttons?: Buttons }) => Promise<number>;
  /** Plain text: for content that may hold HTML characters. */
  plain: (text: string, options?: { replyTo?: number }) => Promise<number>;
  /** A local image; the caption is HTML. */
  photo: (path: string, options?: { caption?: string; spoiler?: boolean; replyTo?: number; buttons?: Buttons }) => Promise<number>;
  /** Anonymous quiz-type poll: each voter sees the right option as soon as they vote. */
  poll: (question: string, options: string[], quiz: { correctOptionId: number; replyTo?: number }) => Promise<number>;
}

export type Messenger = (chat: ChatTarget) => ChatPoster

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

/** A quiz poll posted to a rules chat, and when the answer followed it. */
export interface PostedQuiz {
  messageId: number;
  questionId: string;
  postedAt: Date;
  answeredAt?: Date;
}

/** The rules chat's own record of its quiz polls (MTProto): read once, to fill the database. */
export interface QuizArchive {
  /** Every quiz poll of the chat, newest first. */
  getPostedQuizzes: (chat: ChatTarget) => Promise<PostedQuiz[]>;
}

/** The quiz posts kept in the database, written as the bot posts and answers. */
export interface QuizStore {
  recordPost: (chat: ChatTarget, post: Omit<PostedQuiz, 'answeredAt'>) => Promise<void>;
  /** Stamps the answer's time on the poll's row. */
  recordAnswer: (chat: ChatTarget, quizMessageId: number, answeredAt: Date) => Promise<void>;
  /** Whether the chat has no post yet: its past posts are still to import. */
  isEmpty: (chat: ChatTarget) => Promise<boolean>;
  /** Writes posts from before the database; nothing once the chat has posts. Resolves to how many it wrote. */
  importPosts: (chat: ChatTarget, posts: PostedQuiz[]) => Promise<number>;
}

/** The question bank, kept in the database. */
export interface QuizBank {
  /** The questions to ask: skipped ones left out. */
  asked: () => Promise<BankQuestion[]>;
  /** Skipped ones too: a quiz posted before its question was skipped still gets its answer. */
  find: (id: string) => Promise<BankQuestion | undefined>;
}

/** What the quiz needs to know of the next training. */
export interface NextTraining {
  /** The rules its questions are asked for. */
  mode: () => QuizMode;
}

/** Runs `run` once at `at`, at once when `at` already passed, passing it the time it fired. Returns its cancel. */
export type Timer = (at: Date, run: (firedAt: Date) => void) => () => void
