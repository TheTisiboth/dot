import { type Bot } from 'grammy'
import type { Poll } from 'grammy/types'
import { type PollVotes } from '#quiz/domain/votes'

/** The poll's whole tally; undefined when Telegram does not say which options are right, as for a poll that is no quiz. */
export const pollVotesOf = ({ id, options, total_voter_count, correct_option_ids: correctIds }: Poll): PollVotes | undefined =>
  correctIds && { pollId: id, voters: total_voter_count, correct: correctIds.reduce((sum, at) => sum + (options[at]?.voter_count ?? 0), 0) }

/** Hands the votes of each quiz poll to `onVotes`. Telegram sends a bot those of the polls it posted, anonymous: who voted is never known. */
export const routePolls = (bot: Bot, onVotes: (votes: PollVotes) => Promise<void>): void => {
  bot.on('poll', async ctx => {
    const votes = pollVotesOf(ctx.poll)
    if (votes) await onVotes(votes)
  })
}
