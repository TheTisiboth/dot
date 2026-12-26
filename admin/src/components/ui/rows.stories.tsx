import { type Meta, type StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Rows } from './rows'

const meta: Meta<typeof Rows> = { title: 'Design system/Rows', component: Rows }
export default meta

/** For a move up. */
const moved = (names: string[], from: number, to: number) => [...names.slice(0, to), names[from], ...names.slice(to, from), ...names.slice(from + 1)]

function Roles() {
  const [names, setNames] = useState(['Mark', 'Handler', 'Cutter'])
  return (
    <Rows items={names} keyOf={name => name} onMove={(from, to) => { setNames(moved(names, from, to)) }} onRemove={index => { setNames(names.filter((_, other) => other !== index)) }}>
      {name => <p>{name}</p>}
    </Rows>
  )
}

export const Ordered: StoryObj<typeof Rows> = { render: () => <Roles /> }
