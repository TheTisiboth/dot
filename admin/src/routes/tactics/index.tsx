import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { NoMatch } from '@/components/ui/feedback/noMatch'
import { Page } from '@/components/ui/layout/page'
import { Speech } from '@/components/ui/feedback/speech'
import { TacticCard } from '@/features/tactics/tacticCard'
import { TacticFilters, matchesFilters, tacticFiltersSchema } from '@/features/tactics/tacticFilters'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/tactics/')({
  validateSearch: tacticFiltersSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tactics.queryOptions()),
  component: Tactics
})

function Tactics() {
  const orpc = useOrpc()
  const filters = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: tactics } = useSuspenseQuery(orpc.tactics.queryOptions())
  const shown = tactics.filter(matchesFilters(filters))
  return (
    <Page title="Tactics" actions={<ButtonLink to="/tactics/new" size="sm" icon={Plus}>Add a tactic</ButtonLink>}>
      <TacticFilters filters={filters} onChange={change => { void navigate({ search: previous => ({ ...previous, ...change }), replace: true }) }} />
      {tactics.length === 0 && <Speech><p>No tactic yet. Add the first one!</p></Speech>}
      {tactics.length > 0 && shown.length === 0 && <NoMatch noun="tactic" showAll={<Link from={Route.fullPath} search={{}} className="self-start link">Show all</Link>} />}
      {shown.length > 0 && <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map(tactic => <li key={tactic.id} className="flex"><TacticCard tactic={tactic} /></li>)}</ul>}
    </Page>
  )
}
