const ENTRY = /<script[^>]* src="(\/assets\/[^"]+\.js)"/

/** Back on a panel left open, an installed app above all: reloads it if a new version was deployed meanwhile. */
export const updateOnReturn = (reload: () => void) => {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void updateIfNew(reload)
  })
}

const updateIfNew = async (reload: () => void) => {
  const answer = await fetch('/', { cache: 'no-store' }).catch(() => undefined)
  // Vite names the entry after its content; none in an error page while the bot restarts, nor in development
  const entry = answer?.ok ? ENTRY.exec(await answer.text().catch(() => ''))?.[1] : undefined
  if (entry === undefined || document.querySelector(`script[src="${entry}"]`)) return
  // What is typed in a form, or watched full screen, is not lost: the next return updates
  if (!document.querySelector('form, dialog[open]')) reload()
}
