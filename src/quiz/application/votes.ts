import { type PollVotes } from '#quiz/domain/votes'
import { type QuizStore } from '#quiz/ports'
import { log } from '#shared/logger'

/** Keeps a quiz poll's latest votes. Never throws: a failed write is logged, and the next vote brings the whole tally again. */
export const recordVotes = async (store: Pick<QuizStore, 'recordVotes'>, votes: PollVotes): Promise<void> => {
  try {
    await store.recordVotes(votes)
  } catch (error) {
    log.error('Recording the quiz votes in the database', error)
  }
}
