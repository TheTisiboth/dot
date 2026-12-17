import { createHash } from 'node:crypto'
import { DAY_MS } from '#shared/time'

/** One event of the team's shared calendar. Anyone with the calendar's link reads it (DOT-014). */
export interface CalendarEvent {
  /** Names the event, the same after a change. */
  id: string;
  /** What it is: a website that shows the calendar filters on it. */
  category: 'Training' | 'Tournament';
  title: string;
  /** From one time to another, or whole days as YYYY-MM-DD, the last one included. */
  when: { start: Date; end: Date } | { firstDay: string; lastDay: string };
  location: string;
  /** Plain text. */
  description: string;
  cancelled: boolean;
}

/** What marks an event as the bot's own: any other is someone's, never touched. */
export const OWN_UID_PREFIX = 'dot-'

export const uidOf = ({ id }: CalendarEvent): string => `${OWN_UID_PREFIX}${id}`

const isOver = ({ when }: CalendarEvent, now: Date): boolean => ('end' in when ? when.end : new Date(`${when.lastDay}T24:00`)) <= now

const escapeText = (text: string): string => text.replace(/[;,\\]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n')

/** 20270609T173000Z */
const utcTime = (date: Date): string => date.toISOString().replace(/[-:]|\.\d+/g, '')

const compactDay = (day: string): string => day.replaceAll('-', '')

/** The end of whole days is the day after the last one. */
const dayAfter = (day: string): string => new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10)

const contentOf = ({ category, title, when, location, description, cancelled }: CalendarEvent): string[] => [
  ...'start' in when
    ? [`DTSTART:${utcTime(when.start)}`, `DTEND:${utcTime(when.end)}`]
    : [`DTSTART;VALUE=DATE:${compactDay(when.firstDay)}`, `DTEND;VALUE=DATE:${compactDay(dayAfter(when.lastDay))}`],
  `CATEGORIES:${category}`,
  `SUMMARY:${escapeText(title)}`,
  `LOCATION:${escapeText(location)}`,
  `DESCRIPTION:${escapeText(description)}`,
  `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`
]

/** Changes with anything the event shows: kept in the event, it tells whether the calendar has the latest. */
const versionOf = (event: CalendarEvent): string => createHash('sha256').update(contentOf(event).join('\n')).digest('hex').slice(0, 16)

/** The event as an iCalendar file (RFC 5545). */
// shortcut: long lines are not folded, which the RFC only recommends; fold them if a calendar app refuses one
export const toIcs = (event: CalendarEvent, now: Date): string => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dot//EN',
  'BEGIN:VEVENT', `UID:${uidOf(event)}`, `DTSTAMP:${utcTime(now)}`, ...contentOf(event), `X-DOT-VERSION:${versionOf(event)}`, 'END:VEVENT',
  'END:VCALENDAR', ''
].join('\r\n')

/** What brings the calendar up to date. `published`: the bot's events there that are not over, as uid → version. */
export const calendarChanges = (wanted: readonly CalendarEvent[], published: ReadonlyMap<string, string>, now: Date): { outdated: CalendarEvent[]; obsolete: string[] } => {
  // Those over too: the server's day may end later than ours, and a past event stays
  const uids = new Set(wanted.map(uidOf))
  return {
    outdated: wanted.filter(event => !isOver(event, now) && published.get(uidOf(event)) !== versionOf(event)),
    obsolete: [...published.keys()].filter(uid => !uids.has(uid))
  }
}
