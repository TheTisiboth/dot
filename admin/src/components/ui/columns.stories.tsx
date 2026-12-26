import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Card } from './card'
import { Column, Columns } from './columns'

const CHILDREN = (
  <>
    <Column>
      <Card>First</Card>
      <Card>Under it</Card>
    </Column>
    <Card>Beside</Card>
  </>
)

const meta: Meta<typeof Columns> = { title: 'Design system/Columns', component: Columns, args: { children: CHILDREN } }
export default meta

export const Even: StoryObj<typeof Columns> = {}

export const WideFirst: StoryObj<typeof Columns> = { args: { widths: 'wideFirst' } }
