import { BackLink } from '@/components/backLink'
import { Page } from '@/components/ui/page'

/** For a tournament id the list does not hold, or no longer. */
export function TournamentNotFound() {
  return <Page back={<BackLink to="/tournaments" />} title="This tournament is not there, or no longer." />
}
