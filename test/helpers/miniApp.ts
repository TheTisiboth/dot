import { createHmac } from 'node:crypto'

/** Launch data as Telegram hands it to the bot's Mini App, signed with the bot token (core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app). */
export const signedLaunch = (botToken: string, fields: Record<string, string>): string => {
  const checked = Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, value]) => `${key}=${value}`).join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  return new URLSearchParams({ ...fields, hash: createHmac('sha256', secret).update(checked).digest('hex') }).toString()
}
