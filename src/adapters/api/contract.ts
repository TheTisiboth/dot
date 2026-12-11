import { oc } from '@orpc/contract'
import { z } from 'zod'

// The panel's only import from src/ (DOT-014): zod and oRPC, nothing else
export const contract = {
  /** Who is signed in. */
  me: oc.output(z.object({ telegramId: z.string(), name: z.string(), role: z.enum(['admin', 'owner']) }))
}
