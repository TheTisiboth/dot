import { type ReactNode } from 'react'

const WIDTHS = { even: 'lg:grid-cols-2', wideFirst: 'lg:grid-cols-[3fr_2fr]' }

/** Two columns side by side, one under the other on a small screen. */
export function Columns({ widths = 'even', children }: { widths?: keyof typeof WIDTHS; children: ReactNode }) {
  return <div className={`grid items-start gap-4 ${WIDTHS[widths]}`}>{children}</div>
}

/** One of them, with several things under each other. */
export function Column({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4">{children}</div>
}
