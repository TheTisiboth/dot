import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/actions/button'
import { Card } from '@/components/ui/layout/card'
import { EditableList } from './editableList'
import { Input } from './input'
import { Labelled } from './labelled'

const meta: Meta<typeof EditableList> = { title: 'Forms/EditableList', component: EditableList }
export default meta

interface Role { id: number; name: string }

/** For a move up. */
const moved = (roles: Role[], from: number, to: number) => [...roles.slice(0, to), roles[from], ...roles.slice(to, from), ...roles.slice(from + 1)]

/** The roles of a tactic. */
function Roles({ ordered }: { ordered: boolean }) {
  const [roles, setRoles] = useState<Role[]>([{ id: 1, name: 'Mark' }, { id: 2, name: 'Handler' }, { id: 3, name: 'Cutter' }])
  return (
    <Card className="flex max-w-lg flex-col items-start gap-3 text-sm *:w-full">
      <EditableList
        items={roles}
        keyOf={({ id }) => id}
        onMove={ordered ? (from, to) => { setRoles(moved(roles, from, to)) } : undefined}
        onRemove={index => { setRoles(roles.filter((_, other) => other !== index)) }}
      >
        {({ id, name }) => <Labelled label="Role"><Input value={name} onChange={({ target: { value } }) => { setRoles(roles.map(role => role.id === id ? { id, name: value } : role)) }} /></Labelled>}
      </EditableList>
      <Button variant="outline" size="sm" icon={Plus} onClick={() => { setRoles([...roles, { id: Math.max(0, ...roles.map(({ id }) => id)) + 1, name: '' }]) }}>Add a role</Button>
    </Card>
  )
}

export const Ordered: StoryObj<typeof Roles> = { render: () => <Roles ordered /> }
/** Their order does not count: nothing moves them up. */
export const Unordered: StoryObj<typeof Roles> = { render: () => <Roles ordered={false} /> }
