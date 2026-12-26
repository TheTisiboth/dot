import { type ReactNode } from 'react'
import { WEEKDAYS, formatDay } from '@/lib/format'
import { WEEK } from './month'

/** A month of `Day`s: a grid under its weekdays on a wide screen, a list on a phone. */
export function MonthGrid({ children }: { children: ReactNode }) {
  return (
    <>
      <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground max-sm:hidden">
        {WEEK.map(weekday => <span key={weekday}>{weekday.slice(0, 3)}</span>)}
      </div>
      <ol className="grid gap-2 sm:grid-cols-7 sm:gap-1 max-sm:*:col-start-auto!">{children}</ol>
    </>
  )
}

const TODAY = 'rounded-control bg-tram px-1.5 text-ink'

function DayTitle({ day }: { day: Date }) {
  const isToday = day.toDateString() === new Date().toDateString()
  return (
    <p aria-current={isToday ? 'date' : undefined} className={`text-sm sm:text-xs ${isToday ? 'font-bold' : 'text-muted-foreground'}`}>
      <span className={`sm:sr-only ${isToday ? TODAY : ''}`}>{formatDay(day)}</span>
      <span aria-hidden className={`inline-block max-sm:hidden ${isToday ? TODAY : 'px-1'}`}>{day.getDate()}</span>
    </p>
  )
}

/** One day and what is on it; an `empty` one is left out on a phone. */
export function Day({ day, empty, children }: { day: Date; empty: boolean; children: ReactNode }) {
  return (
    <li
      // The first one goes under its weekday, the others follow
      style={day.getDate() === 1 ? { gridColumnStart: WEEK.indexOf(WEEKDAYS[day.getDay()]) + 1 } : undefined}
      className={`flex min-w-0 flex-col gap-1 rounded-control border-2 p-2 sm:min-h-26 sm:p-1.5 ${empty ? 'border-transparent bg-white/7 max-sm:hidden' : 'paper border-ink bg-card [--ring:var(--primary)]'}`}
    >
      <DayTitle day={day} />
      {children}
    </li>
  )
}
