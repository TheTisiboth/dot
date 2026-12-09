import { CANCELLATION_SIGNATURE } from '#training/domain/markers'

/** What the chat history holds; tests change it between runs to play a restart. */
export interface ChatHistory {
  /** The training post, or undefined when it cannot be found */
  postId?: number;
  thumbsUp: number;
  attendanceReminder: boolean;
  cancellationNotice: boolean;
}

export const TRAINING_POST_ID = 42

/** Reads a scripted chat history instead of MTProto. */
export const makeFakeTrainingHistory = (history: Partial<ChatHistory> = {}) => {
  const chat: ChatHistory = { postId: TRAINING_POST_ID, thumbsUp: 0, attendanceReminder: false, cancellationNotice: false, ...history }

  return {
    chat,
    findAnnouncement: async () => chat.postId,
    getThumbsUpCount: async () => chat.thumbsUp,
    hasBotReplyTo: async () => chat.attendanceReminder,
    hasBotMessageContaining: async (_chat: unknown, text: string) =>
      text === CANCELLATION_SIGNATURE && chat.cancellationNotice
  }
}
