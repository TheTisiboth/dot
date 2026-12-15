/** How many people voted in a quiz poll, and how many of them picked the right option. */
export interface QuizVotes {
  voters: number;
  correct: number;
}

/** The whole tally Telegram sends at each vote. */
export interface PollVotes extends QuizVotes {
  pollId: string;
}
