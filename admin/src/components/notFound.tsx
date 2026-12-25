import { BackLink } from '@/components/ui/backLink'
import { Page } from '@/components/ui/page'
import { Speech } from '@/components/ui/speech'

const TITLES = { '/tactics': 'This tactic is not there, or no longer.', '/tournaments': 'This tournament is not there, or no longer.', '/quiz': 'This question is not there, or no longer.' }

/** For an id the list `to` does not hold, or no longer, inside the layout. */
export function NotFound({ to }: { to: keyof typeof TITLES }) {
  return <Page back={<BackLink to={to} />} title={TITLES[to]}><Speech><p>The Dackel must have buried it.</p></Speech></Page>
}
