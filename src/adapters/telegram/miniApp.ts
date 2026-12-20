import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { type MiniAppLaunch } from '#panel/ports'

// Telegram makes the data anew at each launch: older data was copied from somewhere
const LAUNCH_MAX_AGE_MS = 60 * 60 * 1000

const userSchema = z.object({ id: z.number(), first_name: z.string(), last_name: z.string().optional(), username: z.string().optional(), photo_url: z.string().optional() })

/** Who opened the bot's Mini App, from the launch data Telegram signs with the bot token (core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app). */
export const miniAppLaunch = (botToken: string): MiniAppLaunch => {
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  return (initData, now) => {
    const fields = new URLSearchParams(initData)
    const hash = Buffer.from(fields.get('hash') ?? '', 'hex')
    fields.delete('hash')
    const checked = [...fields].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, value]) => `${key}=${value}`).join('\n')
    const expected = createHmac('sha256', secret).update(checked).digest()
    if (hash.length !== expected.length || !timingSafeEqual(hash, expected)) throw new Error('Mini App launch data not signed with the bot token')
    if (!(now.getTime() - Number(fields.get('auth_date')) * 1000 < LAUNCH_MAX_AGE_MS)) throw new Error('Mini App launch data too old')
    const { id, first_name: firstName, last_name: lastName, username, photo_url: picture } = userSchema.parse(JSON.parse(fields.get('user') ?? 'null'))
    return {
      identity: { telegramId: String(id), name: [firstName, lastName].filter(Boolean).join(' '), username, picture },
      startParam: fields.get('start_param') ?? undefined
    }
  }
}
