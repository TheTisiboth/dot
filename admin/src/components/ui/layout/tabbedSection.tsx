import { type ReactNode } from 'react'

const TAB = 'relative -mb-0.5 inline-flex h-10 items-center rounded-t-xl border-2 px-5 font-semibold'

/** What makes a link one of the tabs of a `TabbedSection`. */
export const sectionTab = (open: boolean) => ({
  'className': `${TAB} ${open ? 'border-ink border-b-muted bg-muted' : 'link border-transparent'}`,
  'aria-current': open ? 'page' : undefined,
  'activeOptions': { exact: true }
}) as const

/** Part of a card with a copy per tab, such as a season: the open tab is one with the box, so that it shows what it changes. */
export function TabbedSection({ title, hint, label, tabs, children }: { title: string; hint: string; label: string; tabs: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-2 flex flex-col gap-3 border-t border-border pt-5 text-sm">
      <div>
        <p className="text-base font-bold">{title}</p>
        <p className="text-muted-foreground">{hint}</p>
      </div>
      <div>
        <nav aria-label={label} className="flex gap-1 px-4">{tabs}</nav>
        <div className="flex flex-col gap-4 rounded-shape border-2 border-ink bg-muted p-4">{children}</div>
      </div>
    </section>
  )
}
