import { oc } from '@orpc/contract'
import { z } from 'zod'

// The panel's only import from src/ (DOT-014): zod and oRPC, nothing else

const location = z.object({ name: z.string(), url: z.string().optional() })

const check = z.discriminatedUnion('state', [
  z.object({ state: z.literal('armed'), at: z.date() }),
  z.object({ state: z.literal('fired'), at: z.date() }),
  z.object({ state: z.literal('skipped'), reason: z.string() })
])

const overview = z.object({
  training: z.object({
    startsAt: z.date(),
    location,
    season: z.enum(['winter', 'summer']),
    state: z.enum(['regular', 'moved', 'cancelled'])
  }),
  announcement: z.discriminatedUnion('state', [
    /** The link opens it in Telegram, when the team chat is a supergroup. */
    z.object({ state: z.literal('posted'), link: z.string().optional() }),
    z.object({ state: z.literal('due'), at: z.date() }),
    z.object({ state: z.literal('missing') }),
    z.object({ state: z.literal('unreadable') })
  ]),
  /** The 👍 so far against the players needed, once the announcement is out and the chat readable. */
  count: z.object({ count: z.number(), threshold: z.number() }).nullable(),
  checks: z.object({ attendanceReminder: check.optional(), cancellationNotice: check.optional() }),
  quiz: z.object({ enabled: z.boolean(), mode: z.enum(['outdoor', 'indoor']), answerDue: z.object({ questionId: z.string(), at: z.date() }).nullable() }),
  health: z.record(z.string(), z.object({ status: z.enum(['ok', 'disabled', 'down']), error: z.string().optional() })),
  version: z.string(),
  startedAt: z.date()
})

export const contract = {
  /** Who is signed in. */
  me: oc.output(z.object({ telegramId: z.string(), name: z.string(), role: z.enum(['admin', 'owner']) })),
  /** What `/status` and `/health` say, now. */
  overview: oc.output(overview)
}
