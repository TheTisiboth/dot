import { BackToTournaments } from './backToTournaments'

/** For a tournament id the list does not hold, or no longer. */
export function TournamentNotFound() {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <BackToTournaments />
      <p>This tournament is not there, or no longer.</p>
    </div>
  )
}
