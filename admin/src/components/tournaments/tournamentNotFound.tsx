import { Link } from '@tanstack/react-router'

/** For a tournament id the list does not hold, or no longer. */
export function TournamentNotFound() {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <Link to="/tournaments" className="self-start underline">Back to the tournaments</Link>
      <p>This tournament is not there, or no longer.</p>
    </div>
  )
}
