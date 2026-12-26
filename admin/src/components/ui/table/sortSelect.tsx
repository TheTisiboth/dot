import { type RowData, type SortingState } from '@tanstack/react-table'
import { Labelled } from '../labelled'
import { type Option, Select } from '../select'
import { type PanelTable } from './tableFeatures'

type Sort = SortingState[number]

const REVERSED = ' reversed'
const valueOf = ({ id, desc }: Sort) => desc ? `${id}${REVERSED}` : id
const sortOf = (value: string): Sort | undefined => value === '' ? undefined : { id: value.replace(REVERSED, ''), desc: value.endsWith(REVERSED) }

/** Sorts the table on a phone, where it has no headers to click. */
export function SortSelect<Row extends RowData>({ table, sort, onSort }: { table: PanelTable<Row>; sort: Sort | undefined; onSort: (sort: Sort | undefined) => void }) {
  const columns = table.getAllLeafColumns().filter(column => column.getCanSort())
  const options = columns.flatMap(({ id, columnDef: { header } }): Option[] => [[valueOf({ id, desc: false }), String(header)], [valueOf({ id, desc: true }), `${String(header)}, reversed`]])
  return (
    <Labelled label="Sort by">
      <Select value={sort ? valueOf(sort) : ''} options={[['', 'As listed'], ...options]} onPick={value => { onSort(sortOf(value)) }} className="w-full" />
    </Labelled>
  )
}
