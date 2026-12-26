import { DayPicker } from 'react-day-picker'
import { dayStart, formatWholeDay, twoDigits } from '@/lib/format'
import { Button } from './button'
import { CALENDAR_CLASSES, CalendarField } from './calendar/calendarField'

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
