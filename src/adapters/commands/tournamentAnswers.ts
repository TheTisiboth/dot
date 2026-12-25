import type { InlineKeyboardMarkup } from 'grammy/types'
import { EMOJIS } from '#shared/emojis'
import { escapeHtml } from '#shared/html'
import { answerLabel } from '#tournament/application/livePosts'
import { type Tournaments } from '#tournament/application/tournaments'
import { type Availability } from '#tournament/domain/tournament'
import { type LivePost } from '#tournament/ports'
import { type PostButtons } from '#adapters/commands/registry'

const NAME = 'tournament_answer'

const SAVED: Record<Availability, (tournament: string) => string> = {
  in: tournament => `${EMOJIS.CHECK_MARK} You're in for ${tournament}.`,
  maybe: tournament => `${EMOJIS.THINKING} You may join ${tournament}.`,
  out: tournament => `${EMOJIS.CROSS_MARK} You can't join ${tournament}.`
}
const isAvailability = (data: string | undefined): data is Availability => data !== undefined && Object.hasOwn(SAVED, data)

/** Under a live post: the tournament's id rides in the button data, so a restart loses nothing. */
export const answerButtons = ({ tournamentId, totals }: LivePost, panelUrl: URL): InlineKeyboardMarkup | undefined => {
  if (!totals) return undefined
  const button = (availability: Availability) => ({ text: answerLabel(availability, totals[availability]), callback_data: `${NAME}:${tournamentId}:${availability}` })
  return { inline_keyboard: [
    [button('in'), button('maybe'), button('out')],
    [{ text: 'Open on the panel', url: new URL(`/tournaments/${tournamentId}`, panelUrl).href }]
  ] }
}

/** Answering for a tournament under its live post. Only the person tapping sees the confirmation, gone by itself unless there is something left to say. */
export const tournamentAnswerButtons = ({ answerFromChat }: Pick<Tournaments, 'answerFromChat'>): PostButtons => ({
  name: NAME,
  onButton: async ({ data, userId, userName, toast, whisper }) => {
    const [id, availability] = data.split(':')
    if (!isAvailability(availability)) return
    const answered = await answerFromChat(Number(id), availability, { telegramId: userId, name: userName }, new Date())
    if ('refused' in answered) {
      await toast(`${EMOJIS.WARNING} Not saved: ${answered.refused}.`)
      return
    }
    if (availability === 'out' || answered.matching !== null) {
      await toast(SAVED[availability](answered.name))
      return
    }
    await whisper(`${SAVED[availability](`<b>${escapeHtml(answered.name)}</b>`)}\nDo you play as FMP or MMP? Say it once on the panel, the bot remembers it.`, { inline_keyboard: [[{ text: 'Set it on the panel', url: answered.url.href }]] })
  }
})
