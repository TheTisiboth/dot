/** A member's reactions to a message, as the Bot API pushes them: the full new list, replacing the last one. */
export interface ReactionUpdate {
  messageId: number;
  /** `user:<id>`, or `chat:<id>` for an anonymous admin reacting as the group */
  actor: string;
  emojis: string[];
}

export const memberActor = (telegramId: number | string): string => `user:${telegramId}`
