import { type Meta, type StoryObj } from '@storybook/react-vite'
import { inRouter } from '../../../.storybook/inRouter'
import { DataTable } from './dataTable'
import { columnsOf } from './table/tableFeatures'

const meta: Meta = { title: 'Design system/DataTable', decorators: [inRouter] }
export default meta

interface Row { name: string; votes: number }
const column = columnsOf<Row>()
const COLUMNS = column.columns([column.accessor('name', { header: 'Question', sortFn: 'text' }), column.accessor('votes', { header: 'Votes', sortFn: 'basic' })])
const table = (data: Row[]) => <DataTable columns={COLUMNS} data={data} rowId={({ name }) => name} noun="questions" />

export const Default: StoryObj = { render: () => table([{ name: 'What is a pick?', votes: 12 }, { name: 'Who calls a foul?', votes: 9 }]) }

export const Empty: StoryObj = { render: () => table([]) }
