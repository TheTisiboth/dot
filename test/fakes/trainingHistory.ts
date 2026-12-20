import { type OverrideStore, type SentPost, type TrainingHistory, type TrainingStore } from '#training/ports'
import { type TrainingOverride } from '#training/domain/overrides'

/** What the history holds; tests change it between runs to play a restart. */
export interface ChatHistory {
  /** The training post, or undefined when it cannot be found */
  postId?: number;
  thumbsUp: number;
  attendanceReminder: boolean;
  cancellationNotice: boolean;
}

export const TRAINING_POST_ID = 42

/** Reads a scripted history instead of the database; the announcements in `rows`, if any, come first. */
export const makeFakeTrainingHistory = (history: Partial<ChatHistory> = {}, rows?: Pick<TrainingHistory, 'findAnnouncement'>) => {
  const chat: ChatHistory = { postId: TRAINING_POST_ID, thumbsUp: 0, attendanceReminder: false, cancellationNotice: false, ...history }

  return {
    chat,
    findAnnouncement: async (...asked: Parameters<TrainingHistory['findAnnouncement']>) => await rows?.findAnnouncement(...asked) ?? chat.postId,
    getThumbsUpCount: async () => chat.thumbsUp,
    hasAttendanceReminder: async () => chat.attendanceReminder,
    hasCancellationNotice: async () => chat.cancellationNotice
  }
}

/** Records the rows the training posts write, in order. */
export const makeFakeTrainingStore = () => {
  const rows: Array<SentPost & { chatId: string }> = []
  const before = (cutoff: Date) => rows.filter(row => row.trainingAt < cutoff)
  const store: TrainingStore & Pick<TrainingHistory, 'findAnnouncement'> = {
    findAnnouncement: async ({ chatId }, trainingAt) =>
      rows.filter(row => row.chatId === chatId && row.post === 'announcement' && row.trainingAt.getTime() === trainingAt.getTime()).at(-1)?.messageId,
    recordSent: async ({ chatId }, sent) => { rows.push({ chatId, ...sent }) },
    hasSent: async ({ chatId }, trainingAt, post) => rows.some(row => row.chatId === chatId && row.post === post && row.trainingAt.getTime() === trainingAt.getTime()),
    recordReaction: async () => undefined,
    countTrainingsBefore: async cutoff => before(cutoff).length,
    deleteTrainingsBefore: async cutoff => {
      const expired = before(cutoff)
      rows.splice(0, rows.length, ...rows.filter(row => !expired.includes(row)))
      return expired.length
    }
  }
  return { ...store, rows }
}

/** Keeps overrides in memory, as the database store serves them. */
export const makeFakeOverrideStore = (initial: TrainingOverride[] = []): OverrideStore => {
  let overrides = initial
  const others = (trainingAt: Date) => overrides.filter(override => override.trainingAt.getTime() !== trainingAt.getTime())
  return {
    all: () => overrides,
    save: async override => { overrides = [...others(override.trainingAt), override] },
    remove: async trainingAt => { overrides = others(trainingAt) }
  }
}
