import { daysUntil } from '#shared/formatters'
import { atTime } from '#shared/time'

export type ApplicationStatus = 'notApplied' | 'applied' | 'waitingList' | 'acceptedNotReplied' | 'acceptedNotConfirmed' | 'confirmed' | 'notAccepted' | 'cancelled'
export type Availability = 'in' | 'maybe' | 'out'
/** Female-matching or male-matching player. */
type Matching = 'fmp' | 'mmp'

/** What the team enters about a tournament; null is not known yet. Days are YYYY-MM-DD. */
export interface TournamentDetails {
  name: string;
  startDate: string;
  endDate: string;
  /** The city. */
  location: string;
  /** Where it is on the map. */
  locationUrl: string | null;
  division: 'softMixed' | 'realMixed' | 'open' | 'women' | null;
  /** Players a side: fives is 5v5. */
  format: 'fours' | 'fives' | 'sixes' | 'sevens' | null;
  surface: 'grass' | 'sand' | 'indoorHall' | 'indoorSand' | 'astroTurfLong' | 'astroTurfShort' | null;
  level: 'low' | 'medium' | 'high' | 'all' | null;
  /** In euros. */
  teamFee: number | null;
  /** In euros. */
  playerFee: number | null;
  /** The last day to apply. */
  applyBy: string | null;
  website: string | null;
  telegramGroup: string | null;
  /** Link to the schedule of its games. */
  timePlan: string | null;
  /** The panel members in charge of the team's application, at least one. */
  applicantIds: number[];
  notes: string | null;
}

/** What someone answers: whether they can play, and as what. */
export interface Answer {
  availability: Availability;
  matching: Matching | null;
  note: string | null;
}

/** A member who answered, or a pickup: a player from outside the panel, whom a member added by name. */
export interface Player extends Answer {
  id: number;
  name: string;
  /** None for a pickup. */
  telegramId: string | null;
  /** Who added the pickup. */
  addedBy: string | null;
  /** Whether they lead the team there: only a member who is in. */
  captain: boolean;
}

export interface Tournament {
  id: number;
  details: TournamentDetails;
  /** Who `applicantIds` are, by name; no username when they have none. */
  applicants: Array<{ id: number; name: string; username: string | null }>;
  status: ApplicationStatus;
  /** The message that told the team of it; none when nothing was posted. */
  postId: number | null;
  /** Whether that message carries the answer buttons and follows each change. */
  livePost: boolean;
  /** Whether the bot pinned it and did not unpin it since. */
  pinned: boolean;
  /** The deadline the team was last reminded of, or did not have to be. */
  remindedFor: string | null;
  /** Bumped at each edit of the details. */
  version: number;
  players: Player[];
}

export interface Headcount {
  fmp: { in: number; maybe: number };
  mmp: { in: number; maybe: number };
  /** Who answered in the chat and never said what they play as. */
  unset: { in: number; maybe: number };
  out: number;
}

/** Whether they can lead the team there: a member who is in. */
export const canBeCaptain = ({ availability, telegramId }: Player): boolean => availability === 'in' && telegramId !== null

export const headcount = (players: readonly Player[]): Headcount => {
  const count = (availability: Availability, matching: Matching | null) =>
    players.filter(player => player.availability === availability && player.matching === matching).length
  const of = (matching: Matching | null) => ({ in: count('in', matching), maybe: count('maybe', matching) })
  return { fmp: of('fmp'), mmp: of('mmp'), unset: of(null), out: players.filter(({ availability }) => availability === 'out').length }
}

export const dayStart = (day: string) => new Date(`${day}T00:00`)

const isBeforeToday = (day: string, now: Date): boolean => dayStart(day) < atTime(now, { hour: 0, minute: 0 })

/** Whether its last day is over. */
export const isPast = ({ endDate }: TournamentDetails, now: Date): boolean => isBeforeToday(endDate, now)

/** The day that may not be given to it: past, unless it is the one `stored`, so a tournament that started can still be edited. */
export const dayMovedToPast = (details: TournamentDetails, stored: TournamentDetails | undefined, now: Date): 'startDate' | 'endDate' | undefined =>
  (['startDate', 'endDate'] as const).find(day => details[day] !== stored?.[day] && isBeforeToday(details[day], now))

/** Whether the team does not play it, for sure. */
export const isOff = (status: ApplicationStatus): boolean => status === 'notAccepted' || status === 'cancelled'

/** Whether its post belongs on top of the chat: the team may still play it. */
export const isToPin = ({ livePost, details, status }: Tournament, now: Date): boolean => livePost && !isPast(details, now) && !isOff(status)

const REMINDER_DAYS_BEFORE = 7

/** Whether a deadline is close enough for a reminder, and not over: its own day still counts. */
export const isDeadlineNear = (applyBy: string, now: Date): boolean => {
  const days = daysUntil(dayStart(applyBy), now)
  return days >= 0 && days <= REMINDER_DAYS_BEFORE
}

/** The deadline to remind the team of now: near, not applied for, and not reminded of yet. */
export const deadlineToRemind = ({ details: { applyBy }, status, remindedFor }: Tournament, now: Date): string | undefined =>
  applyBy !== null && status === 'notApplied' && applyBy !== remindedFor && isDeadlineNear(applyBy, now) ? applyBy : undefined
