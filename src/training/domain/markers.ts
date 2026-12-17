import { EMOJIS } from '#shared/emojis'

// Prepended in code, never left to the LLM, which does not reliably respect the prompt's emoji allowlist
export const MARKERS = {
  ATTENDANCE_REMINDER: EMOJIS.MEGAPHONE,
  CANCELLATION: EMOJIS.CROSS_MARK,
  KEY: EMOJIS.KEY
} as const
