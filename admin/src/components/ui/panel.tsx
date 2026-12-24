import { type ReactNode } from 'react'

/** Opened in place by a button that stays where it is: a question or a few fields, then their buttons. */
export function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Never wider than what it opens in, such as a table on a phone
    <section aria-label={label} className="flex w-full contain-inline-size flex-wrap items-end gap-3 rounded-md bg-muted p-3 text-sm">
      {children}
    </section>
  )
}
