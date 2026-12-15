import { type QuizVotes } from '#quiz/domain/votes'
import { type Buttons, type PostedQuiz, type QuizStore, type VotesReader } from '#quiz/ports'
import { type ChatTarget } from '#shared/chat'
import { log } from '#shared/logger'

// Telegram allows a bot 20 messages a minute in a group: this leaves room for its other posts
export const READ_INTERVAL_MS = 4_000

interface RecoveryDeps {
  /** The rules chat; undefined when none is configured. */
  chat: ChatTarget | undefined;
  store: Pick<QuizStore, 'posts' | 'recordPoll'>;
  readVotes: VotesReader;
  /** What each poll gets under it: reading one edits its buttons. */
  buttonsOf: (questionId: string) => Buttons;
}

/** A poll that had no votes stored, with those just read; undefined when that failed. */
interface RecoveredPoll {
  questionId: string;
  postedAt: Date;
  votes: QuizVotes | undefined;
}

export type VotesRecovery = (polls: 'newest' | 'all') => Promise<RecoveredPoll[]>

/** Stores the votes of the polls that have none, posted before the bot kept them: of the newest one, or of all, newest first. One that fails does not stop the others. */
export const votesRecovery = ({ chat, store, readVotes, buttonsOf }: RecoveryDeps): VotesRecovery => {
  const recover = async (chat: ChatTarget, { messageId, questionId }: PostedQuiz): Promise<QuizVotes | undefined> => {
    try {
      const votes = await readVotes(chat, messageId, buttonsOf(questionId))
      await store.recordPoll(chat, messageId, votes)
      return votes
    } catch (error) {
      log.error(`Recovering the votes of quiz poll ${messageId} (${questionId})`, error)
      return undefined
    }
  }

  return async polls => {
    if (!chat) throw new Error('RULES_CHAT_ID is not set')
    const missing = (await store.posts(chat)).filter(({ votes }) => !votes)
    const recovered: RecoveredPoll[] = []
    for (const post of polls === 'all' ? missing : missing.slice(0, 1)) {
      if (recovered.length > 0) await new Promise(resolve => { setTimeout(resolve, READ_INTERVAL_MS) })
      recovered.push({ questionId: post.questionId, postedAt: post.postedAt, votes: await recover(chat, post) })
    }
    return recovered
  }
}
