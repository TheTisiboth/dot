import { type Api, type Bot, GrammyError } from 'grammy'
import type { Poll } from 'grammy/types'
import { type PollVotes } from '#quiz/domain/votes'
import { type VotesReader } from '#quiz/ports'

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

const isNotModified = (error: unknown): boolean =>
  error instanceof GrammyError && error.description.includes('message is not modified')

/** The Bot API has no call to read a poll, but an edit of its buttons returns it with its votes. */
export const votesReader = (api: Api): VotesReader => async ({ chatId }, messageId, buttons) => {
  const edit = () => api.editMessageReplyMarkup(chatId, messageId, { reply_markup: buttons })
  const edited = await edit().catch(async (error: unknown) => {
    if (!isNotModified(error)) throw error
    // The poll has these buttons already, and Telegram refuses an edit that changes nothing: off, then on again
    await api.editMessageReplyMarkup(chatId, messageId)
    return await edit()
  })
  const votes = edited !== true && edited.poll && pollVotesOf(edited.poll)
  if (!votes) throw new Error(`Telegram did not return the votes of message ${messageId}`)
  return votes
}
