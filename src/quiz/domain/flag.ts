export type FlagReason = 'wrongAnswer' | 'unclear' | 'typo' | 'other'

/** A player's complaint about a question; who made it stays in the store. */
export interface QuizFlag {
  questionId: string;
  reason: FlagReason;
  flaggedAt: Date;
}
