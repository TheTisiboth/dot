import { z } from 'zod'
import { SIDES, TACTIC_MODES } from '#contract'
import { FilterSelect, Filters as FilterRow, SearchFilter, anyOf } from '@/components/ui/display/filters'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from './labels'
import { type Tactic } from './tactic'

/** The list's filters, in the URL: for the `validateSearch` of its route. */
export const tacticFiltersSchema = z.object({
  q: z.string().min(1).optional().catch(undefined),
  mode: z.enum(TACTIC_MODES).optional().catch(undefined),
  side: z.enum(SIDES).optional().catch(undefined)
})

type Filters = z.infer<typeof tacticFiltersSchema>

const { mode: modeOf, side: sideOf } = tacticFiltersSchema.shape

const wordsOf = ({ details: { title, summary, aliases, roles } }: Tactic): string => [title, summary, ...aliases, ...roles.map(({ name }) => name)].join('\n').toLowerCase()

export const matchesFilters = ({ q = '', mode, side }: Filters) => (tactic: Tactic): boolean =>
  wordsOf(tactic).includes(q.trim().toLowerCase())
  && (mode === undefined || tactic.details.modes.includes(mode))
  && (side === undefined || tactic.details.side === side)

export function TacticFilters({ filters: { q, mode, side }, onChange }: { filters: Filters; onChange: (change: Filters) => void }) {
  return (
    <FilterRow>
      <SearchFilter value={q ?? ''} onChange={text => { onChange({ q: text }) }} />
      <FilterSelect label="Indoor / outdoor" value={mode ?? ''} options={anyOf(TACTIC_MODE_LABELS)} onPick={value => { onChange({ mode: modeOf.parse(value) }) }} />
      <FilterSelect label="Offence / defence" value={side ?? ''} options={anyOf(SIDE_LABELS)} onPick={value => { onChange({ side: sideOf.parse(value) }) }} />
    </FilterRow>
  )
}
