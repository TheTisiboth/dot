import { Clock, Globe, Send } from 'lucide-react'
import { ButtonAnchor } from '@/components/ui/actions/buttonLink'
import { Card } from '@/components/ui/layout/card'
import { Fact, Facts } from '@/components/ui/display/facts'
import { formatFee, playFacts } from './labels'
import { Notes } from './notes'
import { type Tournament } from './tournament'

const feeFact = (label: string, fee: number | null) => fee === null ? [] : [{ label, value: formatFee(fee) }]

const linksOf = ({ website, telegramGroup, timePlan }: Tournament['details']) => [
  { url: website, label: 'Website', icon: Globe },
  { url: telegramGroup, label: 'Telegram group', icon: Send },
  { url: timePlan, label: 'Time plan', icon: Clock }
].flatMap(({ url, ...link }) => url ? [{ url, ...link }] : [])

function Links({ links }: { links: ReturnType<typeof linksOf> }) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map(({ url, label, icon }) => <ButtonAnchor key={label} href={url} target="_blank" rel="noreferrer" variant="outline" size="sm" icon={icon}>{label}</ButtonAnchor>)}
    </div>
  )
}

/** How it is played, what it costs, where to read more: only what is known. */
export function Details({ details }: Pick<Tournament, 'details'>) {
  const { teamFee, playerFee, notes } = details
  const facts = [...playFacts(details), ...feeFact('Team fee', teamFee), ...feeFact('Player fee', playerFee)]
  const links = linksOf(details)
  const known = facts.length + links.length > 0
  if (!known && !notes) return null
  return (
    <Card aria-label="Details" className={`grid gap-4 ${known && notes ? 'lg:grid-cols-2 lg:gap-6' : ''}`}>
      {known && (
        <div className="flex flex-col gap-4">
          {facts.length > 0 && (
            <Facts className={`grid-cols-2 ${notes ? '' : 'sm:grid-cols-3 lg:grid-cols-6'}`}>
              {facts.map(({ label, value }) => <Fact key={label} label={label}><span className="font-medium">{value}</span></Fact>)}
            </Facts>
          )}
          {links.length > 0 && <Links links={links} />}
        </div>
      )}
      {notes && <div className={known ? 'border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6' : ''}><Notes notes={notes} /></div>}
    </Card>
  )
}
