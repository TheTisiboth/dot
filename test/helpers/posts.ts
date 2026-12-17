import { EMOJIS } from '#shared/emojis'
import { MARKERS } from '#training/domain/markers'

// The template-only posts, told apart by the emoji each starts with
export const isKeyRequest = (text: string): boolean => text.startsWith(MARKERS.KEY)
export const isCancellationNotice = (text: string): boolean => text.startsWith(MARKERS.CANCELLATION)
export const isChangeNotice = (text: string): boolean => text.startsWith(MARKERS.CANCELLATION) || text.startsWith(EMOJIS.LOCATION)

/** The id of the question a quiz poll asks, from the button under it that flags it. */
export const askedIn = (pollOptions: Record<string, unknown>): string | undefined =>
  /quiz_flag:(\w+)/.exec(JSON.stringify(pollOptions.reply_markup))?.[1]
