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

/** Opened in place by a button that stays where it is: a question or a few fields, then their buttons. In ink on the ground, only tinted in a card. */
export function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Never wider than what it opens in, such as a table on a phone
    <section ref={takeFocus} tabIndex={-1} aria-label={label} className="flex w-full contain-inline-size flex-wrap items-start gap-3 paper rounded-shape border-2 border-(--panel-edge,var(--ink)) bg-muted -outline-offset-4 p-4 [--ring:var(--primary)] text-sm">
      {children}
    </section>
  )
}

/** What a panel ends with, on a line of its own: the action, then the way back. */
export function PanelButtons({ children }: { children: ReactNode }) {
  return <div className="flex w-full flex-wrap gap-3">{children}</div>
}
