import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { SIDES, TACTIC_MODES } from '#contract'
import { type Tactic, TacticCover, TacticPills } from '@/components/tactics/tacticSummary'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Labelled } from '@/components/ui/labelled'
import { Page } from '@/components/ui/page'
import { type Option, Select } from '@/components/ui/select'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from '@/format'
import { useOrpc } from '@/orpc'

const searchSchema = z.object({
  q: z.string().min(1).optional().catch(undefined),
  mode: z.enum(TACTIC_MODES).optional().catch(undefined),
  side: z.enum(SIDES).optional().catch(undefined)
})

type Filters = z.infer<typeof searchSchema>

export const Route = createFileRoute('/tactics/')({
  validateSearch: searchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.tactics.queryOptions()),
  component: Tactics
})

const ANY: Option = ['', 'Any']
const MODE_OPTIONS: Option[] = [ANY, ...Object.entries(TACTIC_MODE_LABELS)]
const SIDE_OPTIONS: Option[] = [ANY, ...Object.entries(SIDE_LABELS)]

const matches = ({ q = '', mode, side }: Filters) => ({ details }: Tactic): boolean =>
  [details.title, details.summary, ...details.aliases, ...details.roles.map(({ name }) => name)].join('\n').toLowerCase().includes(q.trim().toLowerCase())
  && (mode === undefined || details.modes.includes(mode))
  && (side === undefined || details.side === side)

function TacticCard({ id, details }: Tactic) {
  return (
    <li className="flex">
      <Card className="relative flex w-full flex-col gap-2 overflow-hidden focus-within:ring-2 focus-within:ring-ring">
        <div className="-mx-4 -mt-4 mb-2 h-44 border-b border-border"><TacticCover {...details} /></div>
        {/* The whole card opens it */}
        <h2 className="text-base font-semibold wrap-anywhere"><Link to="/tactics/$id" params={{ id: String(id) }} className="underline outline-none after:absolute after:inset-0 hover:no-underline">{details.title}</Link></h2>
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
  const refine = (change: Filters) => { void navigate({ search: previous => ({ ...previous, ...change }), replace: true }) }
  const { q = '', mode = '', side = '' } = filters
  return (
    <Page title="Tactics" actions={<Link to="/tactics/new" className={buttonVariants({ size: 'sm' })}>Add a tactic</Link>}>
      <div className="flex flex-wrap items-end gap-3">
        <Labelled label="Search">
          <Input type="search" value={q} onChange={event => { refine({ q: event.target.value || undefined }) }} />
        </Labelled>
        <Labelled label="Mode">
          <Select value={mode} options={MODE_OPTIONS} onPick={value => { refine({ mode: searchSchema.shape.mode.parse(value) }) }} className="w-36" />
        </Labelled>
        <Labelled label="Offence / defence">
          <Select value={side} options={SIDE_OPTIONS} onPick={value => { refine({ side: searchSchema.shape.side.parse(value) }) }} className="w-36" />
        </Labelled>
      </div>
      {shown.length === 0
        ? (
            <p className="flex flex-col items-center gap-1 py-6 text-center text-muted-foreground">
              {tactics.length === 0 ? 'No tactic yet. Add the first one!' : 'No tactic matches these filters.'}
              {tactics.length > 0 && <Link from={Route.fullPath} search={{}} className="underline">Show all</Link>}
            </p>
          )
        : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map(tactic => <TacticCard key={tactic.id} {...tactic} />)}</ul>}
    </Page>
  )
}
