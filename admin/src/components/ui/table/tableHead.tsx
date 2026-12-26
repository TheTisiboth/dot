import { type Header, type RowData } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { Button } from '../button'
import { type PanelTable, type features } from './tableFeatures'

const SORT_ICONS = { asc: ArrowUp, desc: ArrowDown }
const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

interface HeaderCellProps<Row extends RowData> {
  table: PanelTable<Row>;
  header: Header<typeof features, Row>;
  /** Given, not read from `header`: that one stays the same when the sort changes, so the Compiler would keep the old answer. */
  sorted: false | keyof typeof SORT_ICONS;
}

/** A column's title, which sorts by it when pressed, if it can. */
function HeaderCell<Row extends RowData>({ table, header, sorted }: HeaderCellProps<Row>) {
  const SortIcon = sorted ? SORT_ICONS[sorted] : ChevronsUpDown
  return (
    <th aria-sort={sorted ? ARIA_SORT[sorted] : undefined} className="h-10 font-semibold">
      {header.column.getCanSort()
        ? (
            <Button variant="ghost" size="sm" onClick={header.column.getToggleSortingHandler()} className="-ml-2 px-2 text-left whitespace-normal">
              <table.FlexRender header={header} />
              <SortIcon aria-hidden className={sorted ? 'size-4 shrink-0' : 'size-4 shrink-0 text-muted-foreground'} />
            </Button>
          )
        : <table.FlexRender header={header} />}
    </th>
  )
}

export function TableHead<Row extends RowData>({ table }: { table: PanelTable<Row> }) {
  return (
    <thead className="max-sm:hidden">
      {table.getHeaderGroups().map(group => (
        <tr key={group.id} className="border-b-2 border-ink">
          {group.headers.map(header => <HeaderCell key={header.id} table={table} header={header} sorted={header.column.getIsSorted()} />)}
        </tr>
      ))}
    </thead>
  )
}
