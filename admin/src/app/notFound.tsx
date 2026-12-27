import dackel from '@/assets/dackel.png'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { Card } from '@/components/ui/layout/card'
import { Page } from '@/components/ui/layout/page'
import { Speech } from '@/components/ui/feedback/speech'
import { BackLink } from './backLink'

const BURIED = 'The Dackel must have buried it.'

const TITLES = { '/tactics': 'This tactic is not there, or no longer.', '/tournaments': 'This tournament is not there, or no longer.', '/quiz': 'This question is not there, or no longer.' }

/** For an id the list `to` does not hold, or no longer, inside the layout. */
export function NotFound({ to }: { to: keyof typeof TITLES }) {
  return <Page back={<BackLink to={to} />} title={TITLES[to]}><Speech><p>{BURIED}</p></Speech></Page>
}

/** For an address that is no page. */
export function PageNotFound() {
  return (
    <Page title="Page not found">
      <Card className="flex flex-col items-start gap-4 self-start">
        <img src={dackel} alt="Alles für den Dackel, alles für den Club" lang="de" className="w-md max-w-full" />
        <p className="text-base">{BURIED}</p>
        <ButtonLink to="/">Back to the overview</ButtonLink>
      </Card>
    </Page>
  )
}
