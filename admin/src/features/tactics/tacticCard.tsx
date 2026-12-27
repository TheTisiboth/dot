import { Link } from '@tanstack/react-router'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { type Tactic } from './tactic'
import { TacticCover } from './tacticCover'
import { TacticPills } from './tacticPills'

/** A tactic in the list. */
export function TacticCard({ tactic: { id, details } }: { tactic: Tactic }) {
  return (
    <Card className="relative flex w-full flex-col gap-2 overflow-hidden focus-within:ring-2 focus-within:ring-ring">
      <div className="-mx-4 -mt-4 mb-2 h-44 border-b-2 border-ink sm:-mx-5 sm:-mt-5"><TacticCover {...details} /></div>
      {/* The whole card opens it */}
      <CardTitle className=""><Link to="/tactics/$id" params={{ id: String(id) }} className="link outline-none after:absolute after:inset-0">{details.title}</Link></CardTitle>
      <p className="wrap-anywhere">{details.summary}</p>
      <div className="mt-auto pt-1"><TacticPills {...details} /></div>
    </Card>
  )
}
