import { useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { CALENDAR_CLASSES, CalendarField } from './calendar/calendarField'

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
