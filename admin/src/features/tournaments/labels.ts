import { type Tournament } from './tournament'

export const DIVISION_LABELS = { softMixed: 'Soft mixed', realMixed: 'Real mixed', open: 'Open', women: 'Women' }

export const FORMAT_LABELS = { fours: '4v4', fives: '5v5', sixes: '6v6', sevens: '7v7' }

export const SURFACE_LABELS = { grass: 'Grass', sand: 'Sand', indoorHall: 'Indoor hall', indoorSand: 'Indoor sand', astroTurfLong: 'Astro turf, long', astroTurfShort: 'Astro turf, short' }

export const LEVEL_LABELS = { low: 'Low level', medium: 'Medium level', high: 'High level', all: 'All levels' }

export const APPLICATION_LABELS = {
  notApplied: 'Not applied yet',
  applied: 'Applied, waiting for an answer',
  waitingList: 'Waiting list',
  acceptedNotReplied: 'Accepted, we must reply',
  acceptedNotConfirmed: 'We replied, waiting for confirmation',
  confirmed: 'Confirmed, we\'re going',
  notAccepted: 'Not accepted',
  cancelled: 'Cancelled'
}

export const AVAILABILITY_LABELS = { in: 'I\'m in', maybe: 'Maybe', out: 'Can\'t join' }

export const ANSWERED = { in: 'You\'re in', maybe: 'You might join', out: 'You can\'t join' }

export const MATCHING_LABELS = { fmp: 'FMP', mmp: 'MMP', unset: 'FMP or MMP not set' }

/** FMP or MMP, spelled out: not everyone knows them. */
export const MATCHING_CHOICES = { fmp: 'Female-matching (FMP)', mmp: 'Male-matching (MMP)' }

/** How it is played, each fact with its name: only what is known. */
export const playFacts = ({ division, format, surface, level }: Tournament['details']): Array<{ label: string; value: string }> => [
  { label: 'Division', value: division && DIVISION_LABELS[division] },
  { label: 'Players on the field', value: format && FORMAT_LABELS[format] },
  { label: 'Surface', value: surface && SURFACE_LABELS[surface] },
  { label: 'Level', value: level && LEVEL_LABELS[level] }
].flatMap(({ label, value }) => value ? [{ label, value }] : [])

/** "80€", "12.50€" */
export const formatFee = (euros: number): string => `${Number.isInteger(euros) ? euros : euros.toFixed(2)}€`
