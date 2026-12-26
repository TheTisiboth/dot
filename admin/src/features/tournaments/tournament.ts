import { counted, dayStart, daysUntil } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'

export type Tournament = ApiOutputs['tournaments'][number]
export type Status = Tournament['status']
export type Player = Tournament['players'][number]
export type Availability = Player['availability']
/** What a player plays as; `unset` while they did not say. */
export type Matching = keyof Omit<Tournament['headcount'], 'out'>

export const isPast = ({ details: { endDate } }: Tournament): boolean => daysUntil(endDate) < 0

/** Whether the team can still apply. */
export const canApply = (tournament: Tournament): boolean => tournament.status === 'notApplied' && !isPast(tournament)

/** Whether the team still plays it, or may. */
const isStillOn = ({ status }: Tournament): boolean => status !== 'notAccepted' && status !== 'cancelled'

/** Whether it is played on `day`, and still on. */
export const isOn = (day: Date) => (tournament: Tournament): boolean => {
  const { startDate, endDate } = tournament.details
  return isStillOn(tournament) && dayStart(startDate) <= day && day <= dayStart(endDate)
}

/** Me among its players, once I answered. */
export const meIn = ({ players }: Tournament): Player | undefined => players.find(({ mine }) => mine)

export const myAnswer = (tournament: Tournament): Availability | undefined => meIn(tournament)?.availability

/** No answer of mine yet, or a Maybe, for a tournament the team still plays. */
export const toAnswer = (tournament: Tournament): boolean => {
  const answer = myAnswer(tournament)
  return isStillOn(tournament) && (answer === undefined || answer === 'maybe')
}

/** How many tournaments wait for my answer, in words. */
export const waitingText = (count: number): string => `${counted(count, 'tournament')} ${count === 1 ? 'waits' : 'wait'} for your answer`

export const answeredBy = (availability: Availability) => (player: Player): boolean => player.availability === availability

export const playsAs = (matching: Matching) => (player: Player): boolean => (player.matching ?? 'unset') === matching

/** The groups to show: who did not say what they play as only when there are some. */
export const matchingsOf = ({ unset }: Tournament['headcount']): Matching[] => unset.in + unset.maybe > 0 ? ['fmp', 'mmp', 'unset'] : ['fmp', 'mmp']
