import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from '@radix-ui/react-popover'
import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { buttonVariants } from './button'

export type MonthDay = { month: number; day: number }

// Any year without a 29 February: a date that comes back every year cannot be that one
const YEAR = 2025
const ICON_BUTTON = buttonVariants({ variant: 'ghost', size: 'icon' })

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
      captionLayout="dropdown-months"
      // The weekday differs every year: none shown, and each month starts in the first column
      hideWeekdays
      weekStartsOn={month.getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6}
      formatters={{ formatCaption: monthName, formatYearDropdown: () => '' }}
      labels={{ labelDayButton: dayName, labelGrid: monthName }}
      classNames={{
        months: 'relative',
        nav: 'absolute inset-x-0 top-0 flex justify-between',
        button_previous: `${ICON_BUTTON} aria-disabled:opacity-50`,
        button_next: `${ICON_BUTTON} aria-disabled:opacity-50`,
        month_caption: 'mb-2 flex h-8 items-center justify-center',
        dropdown_root: 'relative block rounded-md border border-border focus-within:ring-2 focus-within:ring-ring',
        // The browser's list, see-through over the caption: without a size it is 0 px wide, nothing to click
        dropdown: 'absolute inset-0 size-full cursor-pointer opacity-0',
        caption_label: 'flex h-8 items-center gap-1 pr-1 pl-2 text-sm font-medium',
        chevron: 'size-4',
        day: 'p-0 text-center',
        day_button: `${ICON_BUTTON} font-normal`,
        selected: '[&>button]:bg-primary [&>button]:text-primary-foreground'
      }}
    />
  )
}

/** shadcn/ui's date picker for a date that comes back every year: a day and a month, so every pick exists. */
export function YearlyDatePicker({ value, onPick, labelledBy }: { value: MonthDay; onPick: (value: MonthDay) => void; labelledBy: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-describedby={labelledBy} className="flex h-9 w-44 items-center justify-between rounded-md border border-border bg-card px-2 text-sm">
        {dayName(dateOf(value))}
        <CalendarIcon aria-hidden className="size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent aria-labelledby={labelledBy} align="start" sideOffset={4} collisionPadding={8} className="z-50 rounded-md border border-border bg-background p-3 shadow-md">
          <YearlyCalendar value={value} onPick={picked => { onPick(picked); setOpen(false) }} />
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  )
}
