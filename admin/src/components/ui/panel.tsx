import { type ReactNode } from 'react'

/** Moves the focus to what just opened, and back to the button that opened it once it closes, unless the person is already elsewhere. */
const takeFocus = (panel: HTMLElement | null) => {
  if (!panel) return
  const opener = document.activeElement
  panel.focus()
  return () => {
    const now = document.activeElement
    if (opener instanceof HTMLElement && (now === document.body || panel.contains(now))) opener.focus()
  }
}

/** Opened in place by a button that stays where it is: a question or a few fields, then their buttons. Tinted without ink: it opens on the ground, and in a card. */
export function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Never wider than what it opens in, such as a table on a phone
    <section ref={takeFocus} tabIndex={-1} aria-label={label} className="flex w-full contain-inline-size flex-wrap items-end gap-3 paper rounded-shape bg-muted p-4 [--ring:var(--primary)] text-sm">
      {children}
    </section>
  )
}
