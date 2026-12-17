import { EMOJIS } from '#shared/emojis'
import { escapeHtml, link } from '#shared/html'
import { atTime } from '#shared/time'
import { type TournamentDetails } from './tournament'

const LABELS: Record<NonNullable<TournamentDetails['division' | 'format' | 'surface' | 'level']>, string> = {
  softMixed: 'Soft mixed', realMixed: 'Real mixed', open: 'Open', women: 'Women',
  fours: '4v4', fives: '5v5', sixes: '6v6', sevens: '7v7',
  grass: 'Grass', sand: 'Sand', indoorHall: 'Indoor hall', indoorSand: 'Indoor sand', astroTurfLong: 'Astro turf, long', astroTurfShort: 'Astro turf, short',
  low: 'Low level', medium: 'Medium level', high: 'High level', all: 'All levels'
}

const DAYS = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

const dayStart = (day: string) => new Date(`${day}T00:00`)

/** Whether its last day is over. */
export const isPast = ({ endDate }: TournamentDetails, now: Date): boolean => dayStart(endDate) < atTime(now, { hour: 0, minute: 0 })

/** Tells the team of a new tournament, as HTML; `url` is its panel page, where they answer. */
export const addedPost = ({ name, startDate, endDate, location, division, format, surface, level, applyBy }: TournamentDetails, applicant: string, url: URL): string => {
  const played = [division, format, surface, level].filter(value => value !== null).map(value => LABELS[value]).join(' · ')
  return [
    `${EMOJIS.FRISBEE} <b>New tournament: ${escapeHtml(name)}</b>`,
    '',
    `${EMOJIS.CALENDAR} ${DAYS.formatRange(dayStart(startDate), dayStart(endDate))}`,
    `${EMOJIS.LOCATION} ${escapeHtml(location)}`,
    ...played ? [`${EMOJIS.RUNNER} ${played}`] : [],
    ...applyBy === null ? [] : [`${EMOJIS.CLOCK} Apply by ${DAYS.format(dayStart(applyBy))}`],
    `${EMOJIS.MEMO} In charge of applying: ${escapeHtml(applicant)}`,
    '',
    `Can you play? ${link(url.href, 'Answer on the panel')}`
  ].join('\n')
}
