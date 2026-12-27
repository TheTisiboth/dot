import { type Header, type Row, type RowData, type SortingState, type TableOptions, useTable } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react'
import { type ReactNode } from 'react'
import { Button } from '@/components/ui/actions/button'
import { CARD } from '@/components/ui/layout/card'
import { Labelled } from '@/components/ui/forms/labelled'
import { type Option, Select } from '@/components/ui/forms/select'
import { Speech } from '@/components/ui/feedback/speech'
import { type PanelTable, features } from './table/tableFeatures'
import { useTableSearch } from './table/tableSearch'

type Sort = SortingState[number]

const REVERSED = ' reversed'
const valueOf = ({ id, desc }: Sort) => desc ? `${id}${REVERSED}` : id
const sortOf = (value: string): Sort | undefined => value === '' ? undefined : { id: value.replace(REVERSED, ''), desc: value.endsWith(REVERSED) }

/** Sorts the table on a phone, where it has no headers to click. */
function SortSelect<Row extends RowData>({ table, sort, onSort }: { table: PanelTable<Row>; sort: Sort | undefined; onSort: (sort: Sort | undefined) => void }) {
  const columns = table.getAllLeafColumns().filter(column => column.getCanSort())
  const options = columns.flatMap(({ id, columnDef: { header } }): Option[] => [[valueOf({ id, desc: false }), String(header)], [valueOf({ id, desc: true }), `${String(header)}, reversed`]])
  return (
    <Labelled label="Sort by">
      <Select value={sort ? valueOf(sort) : ''} options={[['', 'As listed'], ...options]} onPick={value => { onSort(sortOf(value)) }} className="w-full" />
    </Labelled>
  )
}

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

function TableHead<Row extends RowData>({ table }: { table: PanelTable<Row> }) {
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

const ROW = 'border-t border-border first:border-t-0 hover:bg-muted/50 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-4 max-sm:gap-y-1 max-sm:py-3'
/** On a phone, each cell after its column's title, but the first, which stands for the row. */
const CELL = 'max-sm:empty:hidden max-sm:first:w-full max-sm:first:text-base max-sm:first:font-semibold max-sm:first:before:hidden max-sm:last:mt-1.5 max-sm:last:w-full max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)_\'_\'] sm:py-2'

/** A row, with `below` across the table under it when there is something. */
function TableRow<Data extends RowData>({ table, row, below }: { table: PanelTable<Data>; row: Row<typeof features, Data>; below: ReactNode }) {
  const cells = row.getAllCells()
  return (
    <>
      <tr className={ROW}>
        {cells.map(cell => (
          <td key={cell.id} data-label={cell.column.getCanSort() ? cell.column.columnDef.header : undefined} className={CELL}>
            <table.FlexRender cell={cell} />
          </td>
        ))}
      </tr>
      {below && <tr className="max-sm:block"><td colSpan={cells.length} className="pb-2 max-sm:block">{below}</td></tr>}
    </>
  )
}

/** Which of the `count` rows are shown, and the way to the pages before and after. */
function Pagination({ page, pages, pageSize, count, noun, onPage }: { page: number; pages: number; pageSize: number; count: number; noun: string; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-2">
      <span className="mr-auto text-muted-foreground">{`${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, count)} of ${count} ${noun}`}</span>
      <Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => { onPage(page - 1) }}><ChevronLeft aria-hidden className="size-4" /></Button>
      <span className="whitespace-nowrap">{`Page ${page} of ${pages}`}</span>
      <Button variant="outline" size="icon" aria-label="Next page" disabled={page === pages} onClick={() => { onPage(page + 1) }}><ChevronRight aria-hidden className="size-4" /></Button>
    </nav>
  )
}

const PAGE_SIZE = 25

interface DataTableProps<Row extends RowData> {
  columns: TableOptions<typeof features, Row>['columns'];
  data: Row[];
  rowId: (row: Row) => string;
  /** What the rows are, for the count: "questions". */
  noun: string;
  /** Shown under a row, across the table, when it returns something. */
  detail?: (row: Row) => ReactNode;
}

/** Every table of the panel: a click on a header sorts, long ones are paged. On a phone, a list of rows, each under its first column and over its last, with a select to sort. */
export function DataTable<Row extends RowData>({ columns, data, rowId, noun, detail }: DataTableProps<Row>) {
  const pages = Math.max(Math.ceil(data.length / PAGE_SIZE), 1)
  const { page, sort, showPage, sortBy } = useTableSearch(pages)
  const sorting = sort ? [sort] : []
  const table = useTable({
    features,
    columns,
    data,
    getRowId: rowId,
    autoResetPageIndex: false,
    state: { sorting, pagination: { pageIndex: page - 1, pageSize: PAGE_SIZE } },
    onSortingChange: updater => { sortBy((typeof updater === 'function' ? updater(sorting) : updater)[0]) }
  })

  if (data.length === 0) return <Speech><p>{`No ${noun}. Nothing to fetch here.`}</p></Speech>

  return (
    <div className={`${CARD} flex flex-col gap-3 text-sm`}>
      <div className="sm:hidden"><SortSelect table={table} sort={sort} onSort={sortBy} /></div>
      <div className="relative sm:overflow-x-auto">
        <table className="w-full text-left tabular-nums max-sm:block sm:[&_tr>*]:px-2 sm:[&_tr>*:last-child]:pr-4">
          <TableHead table={table} />
          <tbody className="max-sm:block">
            {table.getRowModel().rows.map(row => <TableRow key={row.id} table={table} row={row} below={detail?.(row.original)} />)}
          </tbody>
        </table>
      </div>
      {pages > 1 && <Pagination page={page} pages={pages} pageSize={PAGE_SIZE} count={data.length} noun={noun} onPage={showPage} />}
    </div>
  )
}
