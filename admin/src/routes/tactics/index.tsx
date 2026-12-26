import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { SIDES, TACTIC_MODES } from '#contract'
import { type Tactic, TacticCover, TacticPills } from '@/features/tactics/tacticSummary'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { FilterSelect, Filters, SearchFilter } from '@/components/ui/filters'
import { Page } from '@/components/ui/page'
import { type Option } from '@/components/ui/select'
import { Speech } from '@/components/ui/speech'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from '@/features/tactics/labels'
import { useOrpc } from '@/lib/orpc'

const searchSchema = z.object({
  q: z.string().min(1).optional().catch(undefined),
  mode: z.enum(TACTIC_MODES).optional().catch(undefined),
  side: z.enum(SIDES).optional().catch(undefined)
})

type Search = z.infer<typeof searchSchema>

export const Route = createFileRoute('/tactics/')({
  validateSearch: searchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tactics.queryOptions()),
  component: Tactics
})

const ANY: Option = ['', 'Any']
const MODE_OPTIONS: Option[] = [ANY, ...Object.entries(TACTIC_MODE_LABELS)]
const SIDE_OPTIONS: Option[] = [ANY, ...Object.entries(SIDE_LABELS)]

const matches = ({ q = '', mode, side }: Search) => ({ details }: Tactic): boolean =>
  [details.title, details.summary, ...details.aliases, ...details.roles.map(({ name }) => name)].join('\n').toLowerCase().includes(q.trim().toLowerCase())
  && (mode === undefined || details.modes.includes(mode))
  && (side === undefined || details.side === side)

function TacticCard({ id, details }: Tactic) {
  return (
    <li className="flex">
      <Card className="relative flex w-full flex-col gap-2 overflow-hidden focus-within:ring-2 focus-within:ring-ring">
        <div className="-mx-4 -mt-4 mb-2 h-44 border-b-2 border-ink sm:-mx-5 sm:-mt-5"><TacticCover {...details} /></div>
        {/* The whole card opens it */}
        <CardTitle className=""><Link to="/tactics/$id" params={{ id: String(id) }} className="link outline-none after:absolute after:inset-0">{details.title}</Link></CardTitle>
        <p className="wrap-anywhere">{details.summary}</p>
        <div className="mt-auto pt-1"><TacticPills {...details} /></div>
      </Card>
    </li>
  )
}

function Tactics() {
  const orpc = useOrpc()
  const filters = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: tactics } = useSuspenseQuery(orpc.tactics.queryOptions())
  const shown = tactics.filter(matches(filters))
  const refine = (change: Search) => { void navigate({ search: previous => ({ ...previous, ...change }), replace: true }) }
  const { q = '', mode = '', side = '' } = filters
  return (
    <Page
      title="Tactics"
      actions={(
        <Link to="/tactics/new" className={buttonVariants({ size: 'sm' })}>
          <Plus aria-hidden className="size-4" />
          Add a tactic
        </Link>
      )}
    >
      <Filters>
        <SearchFilter value={q} onChange={text => { refine({ q: text }) }} />
        <FilterSelect label="Indoor / outdoor" value={mode} options={MODE_OPTIONS} onPick={value => { refine({ mode: searchSchema.shape.mode.parse(value) }) }} />
        <FilterSelect label="Offence / defence" value={side} options={SIDE_OPTIONS} onPick={value => { refine({ side: searchSchema.shape.side.parse(value) }) }} />
      </Filters>
      {shown.length === 0
        ? (
            <Speech>
              <p>{tactics.length === 0 ? 'No tactic yet. Add the first one!' : 'No tactic matches these filters.'}</p>
              {tactics.length > 0 && <Link from={Route.fullPath} search={{}} className="self-start link">Show all</Link>}
            </Speech>
          )
        : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map(tactic => <TacticCard key={tactic.id} {...tactic} />)}</ul>}
    </Page>
  )
}
