import { X } from 'lucide-react'
import { Button } from '@/components/ui/actions/button'
import { Hint } from '../hint'
import { Select } from '../select'
import { useFieldContext } from './context'
import { Errors } from './fieldFrame'

interface Member { id: number; name: string }

function PickedMembers({ members, onRemove }: { members: Member[]; onRemove: (id: number) => void }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {members.map(({ id, name }) => (
        <li key={id} className="flex items-center gap-1 rounded-control bg-muted py-1 pl-3 pr-1">
          {name}
          <Button variant="ghost" size="iconSm" aria-label={`Remove ${name}`} onClick={() => { onRemove(id) }}><X aria-hidden className="size-4" /></Button>
        </li>
      ))}
    </ul>
  )
}

/** Some of the `members`, the field holding their ids: the picked ones, each with its Remove, then a select to add one. */
export function MembersField({ label, members, hint }: { label: string; members: readonly Member[]; hint: string }) {
  const field = useFieldContext<number[]>()
  const ids = field.state.value
  const picked = members.filter(({ id }) => ids.includes(id))
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1.5 font-medium">{label}</legend>
      {picked.length > 0 && <PickedMembers members={picked} onRemove={removed => { field.handleChange(ids.filter(id => id !== removed)) }} />}
      <Select
        label="Add someone"
        value=""
        placeholder={picked.length > 0 ? 'Add someone else' : 'Pick someone'}
        options={members.filter(({ id }) => !ids.includes(id)).map(({ id, name }) => [String(id), name])}
        onPick={id => { field.handleChange([...ids, Number(id)]) }}
        className="sm:w-48"
      />
      <Hint>{hint}</Hint>
      <Errors />
    </fieldset>
  )
}
