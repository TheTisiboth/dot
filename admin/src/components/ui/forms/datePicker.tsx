import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from '@radix-ui/react-popover'
import { CalendarIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { dayStart, formatWholeDay, twoDigits } from '@/lib/format'
import { Button, buttonVariants } from '@/components/ui/actions/button'
import { INPUT } from './input'

const DAY_BUTTON = buttonVariants({ variant: 'ghost', size: 'icon' })
const ARROW = buttonVariants({ variant: 'outline', size: 'icon' })

/** shadcn/ui's calendar look, for both pickers. */
const CALENDAR_CLASSES = {
  months: 'relative',
  nav: 'absolute inset-x-0 top-0 flex justify-between',
  button_previous: `${ARROW} aria-disabled:opacity-50`,
  button_next: `${ARROW} aria-disabled:opacity-50`,
  month_caption: 'mb-2 flex h-10 items-center justify-center text-sm font-medium',
  chevron: 'size-4',
  weekday: 'size-10 text-xs font-normal text-muted-foreground',
  day: 'p-0 text-center',
  day_button: `${DAY_BUTTON} font-normal`,
  today: '[&>button]:font-bold [&>button]:underline [&>button]:underline-offset-4',
  outside: 'opacity-40',
  disabled: 'opacity-40 [&>button]:pointer-events-none',
  selected: '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary'
}

/**
 * A field that shows `text`, the `placeholder` while there is none, and opens `children` under it,
 * which get what closes it. A combobox, so that its label names it and its text says its value.
 */
function CalendarField({ text, placeholder, invalid, children }: { text: string | undefined; placeholder: string; invalid?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger role="combobox" aria-invalid={invalid} className={`${INPUT} flex items-center sm:w-48 justify-between gap-2 whitespace-nowrap ${text === undefined ? 'text-muted-foreground' : ''}`}>
        {text ?? placeholder}
        <CalendarIcon aria-hidden className="size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent aria-label="Calendar" align="start" sideOffset={4} collisionPadding={8} className="z-50 flex flex-col items-start gap-2 rounded-shape border-2 border-ink bg-card p-3 shadow-lg">
          {children(() => { setOpen(false) })}
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  )
}

const isoDay = (date: Date): string => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`

/** A day, YYYY-MM-DD, today or later, or '' for none, shown as the `fallback` day if any; `clearable` lets it go back to none, `from` greys out the days before that day too, if any. */
export function DatePicker({ value, onPick, clearable = false, from = '', fallback = '', invalid }: { value: string; onPick: (day: string) => void; clearable?: boolean; from?: string; fallback?: string; invalid?: boolean }) {
  const shown = value === '' ? fallback : value
  const selected = shown === '' ? undefined : dayStart(shown)
  const earliest = from === '' ? undefined : dayStart(from)
  return (
    <CalendarField text={selected && formatWholeDay(selected)} placeholder="Pick a day" invalid={invalid}>
      {close => (
        <>
          <DayPicker
            mode="single"
            required
            autoFocus
            selected={selected}
            defaultMonth={selected ?? earliest}
            disabled={[{ before: new Date() }, earliest !== undefined && { before: earliest }]}
            onSelect={date => { onPick(isoDay(date)); close() }}
            weekStartsOn={1}
            showOutsideDays
            labels={{ labelDayButton: formatWholeDay }}
            classNames={CALENDAR_CLASSES}
          />
          {clearable && value !== '' && <Button variant="outline" size="sm" onClick={() => { onPick(''); close() }}>Clear</Button>}
        </>
      )}
    </CalendarField>
  )
}

export type MonthDay = { month: number; day: number }

// Any year without a 29 February: a date that comes back every year cannot be that one
const YEAR = 2025

const dateOf = ({ month, day }: MonthDay): Date => new Date(YEAR, month - 1, day)
const monthName = (date: Date): string => date.toLocaleDateString('en-GB', { month: 'long' })
const dayName = (date: Date): string => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

function YearlyCalendar({ value, onPick }: { value: MonthDay; onPick: (value: MonthDay) => void }) {
  const [month, setMonth] = useState(() => dateOf({ ...value, day: 1 }))
  return (
    <DayPicker
      mode="single"
      required
      autoFocus
      selected={dateOf(value)}
      onSelect={date => { onPick({ month: date.getMonth() + 1, day: date.getDate() }) }}
      month={month}
      onMonthChange={setMonth}
      startMonth={new Date(YEAR, 0)}
      endMonth={new Date(YEAR, 11)}
      // The weekday differs every year: none shown, and each month starts in the first column
      hideWeekdays
      weekStartsOn={month.getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6}
      formatters={{ formatCaption: monthName }}
      labels={{ labelDayButton: dayName, labelGrid: monthName }}
      classNames={CALENDAR_CLASSES}
    />
  )
}

/** shadcn/ui's date picker for a date that comes back every year: a day and a month, so every pick exists. */
export function YearlyDatePicker({ value, onPick }: { value: MonthDay; onPick: (value: MonthDay) => void }) {
  return (
    <CalendarField text={dayName(dateOf(value))} placeholder="Pick a day">
      {close => <YearlyCalendar value={value} onPick={picked => { onPick(picked); close() }} />}
    </CalendarField>
  )
}
