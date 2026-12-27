import { SectionTitle } from '@/components/ui/layout/sectionTitle'
import { dayStart, formatMonth } from '@/lib/format'
import { type Tournament } from './tournament'
import { TournamentCard } from './tournamentCard'

/** Consecutive tournaments that start in the same month, under it. */
const byMonth = (tournaments: Tournament[]) => tournaments.reduce<{ month: string; tournaments: Tournament[] }[]>((groups, tournament) => {
  const month = formatMonth(dayStart(tournament.details.startDate))
  const last = groups.at(-1)
  if (last?.month === month) last.tournaments.push(tournament)
  else groups.push({ month, tournaments: [tournament] })
  return groups
}, [])

/** The tournaments as cards, in the order given. */
export function TournamentsByMonth({ tournaments }: { tournaments: Tournament[] }) {
  return byMonth(tournaments).map(({ month, tournaments: inMonth }) => (
    <section key={month} className="flex flex-col gap-3">
      <SectionTitle>{month}</SectionTitle>
      <ul className="grid gap-4 lg:grid-cols-2">{inMonth.map(tournament => <li key={tournament.id} className="flex"><TournamentCard tournament={tournament} /></li>)}</ul>
    </section>
  ))
}
