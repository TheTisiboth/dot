import { type RowData, type TableOptions, useTable } from '@tanstack/react-table'
import { type ReactNode } from 'react'
import { CARD } from './card'
import { Speech } from './speech'
import { Pagination } from './table/pagination'
import { SortSelect } from './table/sortSelect'
import { features } from './table/tableFeatures'
import { TableHead } from './table/tableHead'
import { TableRow } from './table/tableRow'
import { useTableSearch } from './table/tableSearch'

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
