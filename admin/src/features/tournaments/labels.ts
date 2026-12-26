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

export const MATCHING_LABELS = { fmp: 'FMP', mmp: 'MMP', unset: 'FMP or MMP not set' }

/** "80€", "12.50€" */
export const formatFee = (euros: number): string => `${Number.isInteger(euros) ? euros : euros.toFixed(2)}€`
