import { useSuspenseQuery } from '@tanstack/react-query'
import { Speech } from '@/components/ui/feedback/speech'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { TRAINING_STATE_LABELS } from './labels'
import { PlayersIn } from './playersIn'

/** How to say you come, on the announcement itself, once it is posted. */
function HowToJoin({ announcement }: { announcement: ApiOutputs['overview']['announcement'] }) {
  if (announcement.state !== 'posted') return null
  return <p>{announcement.link ? <a className="link" href={announcement.link}>Coming? Give a 👍 on the announcement</a> : 'Coming? Give a 👍 on the announcement in the team chat.'}</p>
}

/** What everyone opens the panel for: when, where, and whether there are enough of us. */
export function NextTraining() {
  const orpc = useOrpc()
  const { data: { training, count, announcement, joined } } = useSuspenseQuery(orpc.overview.queryOptions({ select: ({ training, count, announcement, joined }) => ({ training, count, announcement, joined }) }))
  return (
    <Speech>
      <h2 className="text-base font-bold">Next training</h2>
      <p className="font-ink text-4xl leading-none sm:text-5xl">{formatDateTime(training.startsAt)}</p>
      {training.title && <p className="text-lg font-bold">{training.title}</p>}
      <p>{training.location.url ? <a className="link" href={training.location.url}>{training.location.name}</a> : training.location.name}</p>
      <p className="text-sm text-muted-foreground">{`${training.season === 'winter' ? 'Winter' : 'Summer'} season · ${TRAINING_STATE_LABELS[training.state]}`}</p>
      {count && <PlayersIn count={count.count} needed={count.threshold} />}
      {!joined && training.state !== 'cancelled' && <HowToJoin announcement={announcement} />}
    </Speech>
  )
}
