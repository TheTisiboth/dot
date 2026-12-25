import { type ReactElement, type ReactNode } from 'react'
import { ResponsiveContainer } from 'recharts'

export const X_AXIS = { tick: { fontSize: 12 } }
/** As wide as its numbers: the default leaves an empty strip that pushes the chart to the right. */
export const Y_AXIS = { ...X_AXIS, width: 'auto' as const }
export const GRID = { vertical: false, stroke: 'var(--border)' }

/** A Recharts chart as wide as its card, read out as `label`. */
export function Chart({ label, small = false, children }: { label: string; small?: boolean; children: ReactElement }) {
  return <div className={small ? 'h-32' : 'h-72'} role="img" aria-label={label}><ResponsiveContainer>{children}</ResponsiveContainer></div>
}

/** What the bars, dots and lines stand for, each a `LegendItem`. */
export function Legend({ children }: { children: ReactNode }) {
  return <ul className="flex flex-wrap gap-x-6 gap-y-1">{children}</ul>
}

export function LegendItem({ mark, children }: { mark: ReactElement; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg aria-hidden viewBox="0 0 12 12" className="size-3 shrink-0">{mark}</svg>
      {children}
    </li>
  )
}

/** About the bar or dot under the mouse: its `title`, then the rest. */
export function ChartTooltip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="max-w-64 rounded-control border-2 border-ink bg-card p-2 text-xs whitespace-normal shadow-lg">
      <p className="text-muted-foreground">{title}</p>
      {children}
    </div>
  )
}
