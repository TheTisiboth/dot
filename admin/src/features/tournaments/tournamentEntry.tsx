import { Link } from '@tanstack/react-router'
import { DAY_ENTRY } from '@/components/ui/display/dayEntry'
import { AvailabilityIcon } from './availability'
import { ANSWERED, APPLICATION_LABELS } from './labels'
import { type Tournament, myAnswer } from './tournament'

/** A tournament on a day of the calendar. Its colour says whether the team goes, as its last line; the icon, on white to show on either colour, my answer. */
export function TournamentEntry({ tournament }: { tournament: Tournament }) {
  const { id, status, details: { name, location } } = tournament
  const mine = myAnswer(tournament)
  return (
    <Link to="/tournaments/$id" params={{ id: String(id) }} className={`${DAY_ENTRY} block ${status === 'confirmed' ? 'bg-primary text-primary-foreground' : 'bg-tram'}`}>
      {mine && <span role="img" aria-label={ANSWERED[mine]} className="mr-1 inline-flex rounded-full bg-field align-text-bottom"><AvailabilityIcon availability={mine} /></span>}
      <strong className="underline">{name}</strong>
      {` · ${location}`}
      <span className="block">{APPLICATION_LABELS[status]}</span>
    </Link>
  )
}
