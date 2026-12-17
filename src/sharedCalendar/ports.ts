/** The calendar the team subscribes to, where others may add events too. */
export interface SharedCalendar {
  /** The bot's own events that are not over at `now`, as uid → version. */
  published: (now: Date) => Promise<Map<string, string>>;
  /** Adds the event, or replaces the one with this uid. */
  put: (uid: string, ics: string) => Promise<void>;
  /** Also fine when it is gone already. */
  remove: (uid: string) => Promise<void>;
}
