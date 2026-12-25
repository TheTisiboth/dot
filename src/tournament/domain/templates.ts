import { EMOJIS } from '#shared/emojis'
import { daysUntil } from '#shared/formatters'
import { escapeHtml, link, locationLink } from '#shared/html'
import { type ApplicationStatus, type Availability, type Tournament, type TournamentDetails, dayStart, headcount } from '#tournament/domain/tournament'

const LABELS: Record<NonNullable<TournamentDetails['division' | 'format' | 'surface' | 'level']>, string> = {
  softMixed: 'Soft mixed', realMixed: 'Real mixed', open: 'Open', women: 'Women',
  fours: '4v4', fives: '5v5', sixes: '6v6', sevens: '7v7',
  grass: 'Grass', sand: 'Sand', indoorHall: 'Indoor hall', indoorSand: 'Indoor sand', astroTurfLong: 'Astro turf, long', astroTurfShort: 'Astro turf, short',
  low: 'Low level', medium: 'Medium level', high: 'High level', all: 'All levels'
}

const APPLICATION: Record<ApplicationStatus, string> = {
  notApplied: 'Not applied yet', applied: 'Applied, waiting for an answer', waitingList: 'Waiting list', acceptedNotReplied: 'Accepted, we must reply',
  acceptedNotConfirmed: 'We replied, waiting for confirmation', confirmed: 'Confirmed, we\'re going', notAccepted: 'Not accepted', cancelled: 'Cancelled'
}

export const ANSWERS: Record<Availability, string> = { in: `${EMOJIS.CHECK_MARK} In`, maybe: `${EMOJIS.THINKING} Maybe`, out: `${EMOJIS.CROSS_MARK} Can't` }

const labelled = (...values: Array<keyof typeof LABELS | null>) => values.filter(value => value !== null).map(value => LABELS[value]).join(' · ')

const DAYS = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

const datesLine = ({ startDate, endDate }: TournamentDetails) => `${EMOJIS.CALENDAR} ${DAYS.formatRange(dayStart(startDate), dayStart(endDate))}`

const applicantsLine = (applicants: ReadonlyArray<{ name: string }>) => `${EMOJIS.MEMO} In charge of applying: ${escapeHtml(applicants.map(({ name }) => name).join(', '))}`

const answerLine = (url: URL) => `Can you play? ${link(url.href, 'Answer on the panel')}`

const titleLine = (name: string) => `${EMOJIS.FRISBEE} <b>New tournament: ${escapeHtml(name)}</b>`

const detailLines = (details: TournamentDetails): string[] => {
  const { location, locationUrl, division, format, surface, level } = details
  const played = labelled(division, format, surface, level)
  return [
    datesLine(details),
    `${EMOJIS.LOCATION} ${locationLink({ name: location, url: locationUrl ?? undefined })}`,
    ...played ? [`${EMOJIS.RUNNER} ${played}`] : []
  ]
}

/** Tells the team of a new tournament, as HTML; `url` is its panel page, where they answer. */
export const addedPost = (details: TournamentDetails, applicants: ReadonlyArray<{ name: string }>, url: URL): string => {
  const { name, applyBy } = details
  return [
    titleLine(name),
    '',
    ...detailLines(details),
    ...applyBy === null ? [] : [`${EMOJIS.CLOCK} Apply by ${DAYS.format(dayStart(applyBy))}`],
    applicantsLine(applicants),
    '',
    answerLine(url)
  ].join('\n')
}

/** The text of the live post, as HTML: the tournament as it is now, and who answered what, never their notes. */
export const livePost = ({ details, applicants, status, players }: Tournament): string => {
  const { name, applyBy } = details
  const deadline = status === 'notApplied' && applyBy !== null ? `, apply by ${DAYS.format(dayStart(applyBy))}` : ''
  const answers = (Object.keys(ANSWERS) as Availability[]).flatMap(availability => {
    const names = players.filter(player => player.availability === availability).map(player => player.name)
    return names.length > 0 ? [`${ANSWERS[availability]} (${names.length}): ${escapeHtml(names.join(', '))}`] : []
  })
  return [
    titleLine(name),
    '',
    ...detailLines(details),
    `${EMOJIS.CLOCK} ${APPLICATION[status]}${deadline}`,
    applicantsLine(applicants),
    ...answers.length > 0 ? ['', ...answers] : []
  ].join('\n')
}

/** What becomes of the live post of a deleted tournament. */
export const deletedPost = ({ details }: Tournament): string => [
  `${EMOJIS.CROSS_MARK} <b>${escapeHtml(details.name)}: deleted</b>`,
  '',
  datesLine(details)
].join('\n')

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
  const { fmp, mmp, unset } = headcount(players)
  const deadline = dayStart(applyBy)
  return [
    `${EMOJIS.CLOCK} <b>${escapeHtml(name)}: ${daysLeft(daysUntil(deadline, now))} to apply</b>`,
    '',
    `${EMOJIS.CALENDAR} We have not applied yet, the deadline is ${DAYS.format(deadline)}`,
    applicantsLine(applicants),
    `${EMOJIS.RUNNER} FMP: ${fmp.in} joining, ${fmp.maybe} maybe`,
    `${EMOJIS.RUNNER} MMP: ${mmp.in} joining, ${mmp.maybe} maybe`,
    ...unset.in + unset.maybe > 0 ? [`${EMOJIS.RUNNER} FMP or MMP not set: ${unset.in} joining, ${unset.maybe} maybe`] : [],
    '',
    answerLine(url)
  ].join('\n')
}
