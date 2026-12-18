/** In Telegram's in-app browser or a Mini App: Telegram adds one of these to the page, its user agent tells nothing. */
export const inTelegram = () => ['TelegramWebview', 'TelegramWebviewProxy', 'TelegramWebviewProxyProto'].some(name => name in window)

/** Opened by Telegram as the bot's Mini App: logs in with the launch data Telegram signed, then goes to the page its link named. */
export const enterFromTelegram = async (): Promise<void> => {
  const initData = new URLSearchParams(window.location.hash.slice(1)).get('tgWebAppData')
  if (!initData) return
  const answer = await fetch('/auth/telegram-app', { method: 'POST', body: initData }).catch(() => undefined)
  const { to } = answer?.ok ? await answer.json() as { to: string } : { to: `${window.location.pathname}${window.location.search}` }
  // Out of the address bar: the launch data logs in whoever has it, for an hour
  window.history.replaceState(null, '', to)
}
