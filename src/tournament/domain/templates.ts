import { EMOJIS } from '#shared/emojis'
import { daysUntil } from '#shared/formatters'
import { escapeHtml, link, locationLink } from '#shared/html'
import { type Tournament, type TournamentDetails, dayStart, headcount } from './tournament'

const LABELS: Record<NonNullable<TournamentDetails['division' | 'format' | 'surface' | 'level']>, string> = {
  softMixed: 'Soft mixed', realMixed: 'Real mixed', open: 'Open', women: 'Women',
  fours: '4v4', fives: '5v5', sixes: '6v6', sevens: '7v7',
  grass: 'Grass', sand: 'Sand', indoorHall: 'Indoor hall', indoorSand: 'Indoor sand', astroTurfLong: 'Astro turf, long', astroTurfShort: 'Astro turf, short',
  low: 'Low level', medium: 'Medium level', high: 'High level', all: 'All levels'
}

const labelled = (...values: Array<keyof typeof LABELS | null>) => values.filter(value => value !== null).map(value => LABELS[value]).join(' · ')

const DAYS = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

const datesLine = ({ startDate, endDate }: TournamentDetails) => `${EMOJIS.CALENDAR} ${DAYS.formatRange(dayStart(startDate), dayStart(endDate))}`

const applicantsLine = (applicants: ReadonlyArray<{ name: string }>) => `${EMOJIS.MEMO} In charge of applying: ${escapeHtml(applicants.map(({ name }) => name).join(', '))}`

const answerLine = (url: URL) => `Can you play? ${link(url.href, 'Answer on the panel')}`

/** Tells the team of a new tournament, as HTML; `url` is its panel page, where they answer. */
export const addedPost = (details: TournamentDetails, applicants: ReadonlyArray<{ name: string }>, url: URL): string => {
  const { name, location, locationUrl, division, format, surface, level, applyBy } = details
  const played = labelled(division, format, surface, level)
  return [
    `${EMOJIS.FRISBEE} <b>New tournament: ${escapeHtml(name)}</b>`,
    '',
    datesLine(details),
    `${EMOJIS.LOCATION} ${locationLink({ name: location, url: locationUrl ?? undefined })}`,
    ...played ? [`${EMOJIS.RUNNER} ${played}`] : [],
    ...applyBy === null ? [] : [`${EMOJIS.CLOCK} Apply by ${DAYS.format(dayStart(applyBy))}`],
    applicantsLine(applicants),
    '',
    answerLine(url)
  ].join('\n')
}

/** What a link to its page shows in a chat, as plain text. Public: no name, count, status, fee, note or group link (DOT-014). */
export const tournamentCard = (details: TournamentDetails): { title: string; description: string } => {
  const { name, location, division, format, surface } = details
  const played = labelled(division, format, surface)
  return {
    title: name,
    description: [datesLine(details), `${EMOJIS.LOCATION} ${location}`, ...played ? [`${EMOJIS.RUNNER} ${played}`] : []].join('\n')
  }
}

/** The tournament in the shared calendar, as plain text; `url` is its panel page. Public: what its organisers publish, nothing of the team (DOT-014). */
export const tournamentEvent = (id: number, details: TournamentDetails, url: URL) => {
  const { name, startDate, endDate, location, locationUrl, division, format, surface, level, website, timePlan } = details
  const played = labelled(division, format, surface, level)
  return {
    id: `tournament-${id}`,
    category: 'Tournament' as const,
    title: name,
    when: { firstDay: startDate, lastDay: endDate },
    location,
    description: [
      ...played ? [played] : [],
      ...locationUrl ? [`Map: ${locationUrl}`] : [],
      ...website ? [`Website: ${website}`] : [],
      ...timePlan ? [`Time plan: ${timePlan}`] : [],
      `Can you play? ${url.href}`
    ].join('\n'),
    cancelled: false
  }
}

const daysLeft = (days: number): string => days === 0 ? 'last day' : days === 1 ? '1 day left' : `${days} days left`

/** Reminds the team to apply by `applyBy`, as HTML, with who can play so far. */
export const deadlineReminder = ({ details: { name }, applicants, players }: Tournament, applyBy: string, url: URL, now: Date): string => {
  const { fmp, mmp } = headcount(players)
  const deadline = dayStart(applyBy)
  return [
    `${EMOJIS.CLOCK} <b>${escapeHtml(name)}: ${daysLeft(daysUntil(deadline, now))} to apply</b>`,
    '',
    `${EMOJIS.CALENDAR} We have not applied yet, the deadline is ${DAYS.format(deadline)}`,
    applicantsLine(applicants),
    `${EMOJIS.RUNNER} FMP: ${fmp.in} joining, ${fmp.maybe} maybe`,
    `${EMOJIS.RUNNER} MMP: ${mmp.in} joining, ${mmp.maybe} maybe`,
    '',
    answerLine(url)
  ].join('\n')
}
