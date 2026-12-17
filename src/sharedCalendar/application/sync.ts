import { log } from '#shared/logger'
import { type CalendarEvent, calendarChanges, toIcs, uidOf } from '#sharedCalendar/domain/event'
import { type SharedCalendar } from '#sharedCalendar/ports'

// A server restart passes before it: only an outage that lasts is worth a message
const FAILURES_BEFORE_REPORT = 3

interface CalendarSyncDeps {
  /** Every event the calendar should hold from `now` on; past ones may be among them. */
  events: (now: Date) => Promise<CalendarEvent[]>;
  calendar: SharedCalendar;
  /** Tells the operators it keeps failing. */
  report: (text: string) => Promise<unknown>;
}

/** Brings the shared calendar up to date, writing only what changed. Never throws: the next run catches up. */
export const calendarSync = ({ events, calendar, report }: CalendarSyncDeps) => {
  let failures = 0

  const sync = async (now: Date): Promise<void> => {
    const { outdated, obsolete } = calendarChanges(await events(now), await calendar.published(now), now)
    for (const event of outdated) await calendar.put(uidOf(event), toIcs(event, now))
    for (const uid of obsolete) await calendar.remove(uid)
    if (outdated.length + obsolete.length > 0) log.scheduler(`🗓️ Shared calendar: ${outdated.length} events written, ${obsolete.length} removed`)
  }

  return async (now: Date): Promise<void> => {
    try {
      await sync(now)
      if (failures > 0) log.scheduler('🗓️ Shared calendar up to date again')
      failures = 0
    } catch (error) {
      failures += 1
      // Not at each run: an outage would fill the log
      if (failures === 1) log.error('Updating the shared calendar - tried again at the next run', error)
      if (failures !== FAILURES_BEFORE_REPORT) return
      await report('The bot cannot update the shared calendar: it may show old trainings and tournaments. It keeps trying; the reason is in its log.')
        .catch((reportError: unknown) => { log.error('Reporting that the shared calendar is not updated', reportError) })
    }
  }
}
