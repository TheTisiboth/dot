import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Trophy } from 'lucide-react'
import { Card, CardTitle } from '@/components/ui/card'
import { useOrpc } from '@/lib/orpc'
import { isPast, toAnswer, waitingText } from './tournamentSummary'

/** On the overview: whether a tournament waits for my answer. */
export function TournamentsCard() {
  const orpc = useOrpc()
  const { data: ahead } = useSuspenseQuery(orpc.tournaments.queryOptions({ select: tournaments => tournaments.filter(tournament => !isPast(tournament)) }))
  const waiting = ahead.filter(toAnswer).length
  const text = ahead.length === 0 ? 'No tournament ahead' : 'None waits for your answer'
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={Trophy}>Tournaments</CardTitle>
      {waiting > 0
        ? <Link to="/tournaments" search={{ answer: 'open' }} className="link">{waitingText(waiting)}</Link>
        : <p>{text}</p>}
    </Card>
  )
}
