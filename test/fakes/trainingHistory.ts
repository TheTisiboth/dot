import { CANCELLATION_SIGNATURE } from '../../src/training/domain/markers'

/** What the chat history holds; tests change it between runs to play a restart. */
export interface ChatHistory {
  /** The training post, or undefined when it cannot be found */
  postId?: number;
  thumbsUp: number;
  reminder: boolean;
  cancellation: boolean;
}

export const TRAINING_POST_ID = 42

/** Reads a scripted chat history instead of MTProto. */
export const makeFakeTrainingHistory = (history: Partial<ChatHistory> = {}) => {
  const chat: ChatHistory = { postId: TRAINING_POST_ID, thumbsUp: 0, reminder: false, cancellation: false, ...history }

  return {
    chat,
    findAnnouncement: async () => chat.postId,
    getThumbsUpCount: async () => chat.thumbsUp,
    hasBotReplyTo: async () => chat.reminder,
    hasBotMessageContaining: async (_chatId: string, _threadId: number | undefined, text: string) =>
      text === CANCELLATION_SIGNATURE && chat.cancellation
  }
}
