import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Button } from '@/components/ui/actions/button'
import { NoMatch } from '@/components/ui/feedback/noMatch'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { FilterSelect, Filters, SearchFilter, anyOf } from './filters'

const meta: Meta<typeof Filters> = { title: 'Display/Filters', component: Filters }
export default meta

const SIDES = { offence: 'Offence', defence: 'Defence' }
const TACTICS = [
  { title: 'Vertical stack', side: 'offence' },
  { title: 'Horizontal stack', side: 'offence' },
  { title: 'Zone with a cup', side: 'defence' }
] as const

const NONE = { search: '', side: '' }

/** Over the list they filter, which says so once nothing is left. */
function Tactics() {
  const [filters, setFilters] = useState(NONE)
  const { search, side } = filters
  const shown = TACTICS.filter(tactic => tactic.title.toLowerCase().includes(search.toLowerCase()) && (side === '' || tactic.side === side))
  return (
    <div className="flex flex-col gap-5">
      <Filters>
        <SearchFilter value={search} onChange={(text = '') => { setFilters({ search: text, side }) }} />
        <FilterSelect label="Side" value={side} options={anyOf(SIDES)} onPick={picked => { setFilters({ search, side: picked }) }} />
      </Filters>
      {shown.map(tactic => (
        <Card key={tactic.title} className="max-w-sm">
          <CardTitle className="">{tactic.title}</CardTitle>
          {SIDES[tactic.side]}
        </Card>
      ))}
      {shown.length === 0 && <NoMatch noun="tactic" showAll={<Button variant="outline" size="sm" className="self-start" onClick={() => { setFilters(NONE) }}>Show all</Button>} />}
    </div>
  )
}

export const Default: StoryObj<typeof Filters> = { render: () => <Tactics /> }

/** `wide`, for options that are sentences. */
function Application() {
  const [status, setStatus] = useState('')
  return <Filters><FilterSelect wide label="Our application" value={status} options={[['', 'Any'], ['applied', 'Applied, waiting for the answer'], ['accepted', 'Accepted, waiting for our reply']]} onPick={setStatus} /></Filters>
}

export const Wide: StoryObj<typeof Filters> = { render: () => <Application /> }
