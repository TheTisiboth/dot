import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  type RowData,
  type SortingState,
  type TableOptions,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'

const PAGE_SIZE = 25
const SORT_ICONS = { asc: ArrowUp, desc: ArrowDown }
const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, datetime: sortFn_datetime, text: sortFn_text }
})

/** A column's `accessor` value is what it sorts on, its `cell` what it shows; a `display` column does not sort. */
export const columnsOf = <Row extends RowData>() => createColumnHelper<typeof features, Row>()

/** The sort and the page, in the URL so a refresh or a shared link keeps them. */
interface TableSearch { sort?: string; desc?: boolean; page?: number }

/** For the `validateSearch` of each route that shows a `DataTable`. */
export const tableSearch = ({ sort, desc, page }: Record<string, unknown>): TableSearch => ({
  sort: typeof sort === 'string' ? sort : undefined,
  desc: desc === true ? true : undefined,
  page: typeof page === 'number' && Number.isInteger(page) && page > 1 ? page : undefined
})

interface DataTableProps<Row extends RowData> {
  columns: TableOptions<typeof features, Row>['columns'];
  data: Row[];
  rowId: (row: Row) => string;
  /** What the rows are, for the count: "questions". */
  noun: string;
  /** Shown under a row, across the table, when it returns something. */
  detail?: (row: Row) => ReactNode;
}

/** Every table of the panel: a click on a header sorts, long ones are paged. */
export function DataTable<Row extends RowData>({ columns, data, rowId, noun, detail }: DataTableProps<Row>) {
  const search: TableSearch = useSearch({ strict: false })
  const navigate = useNavigate()
  const pages = Math.max(Math.ceil(data.length / PAGE_SIZE), 1)
  const page = Math.min(search.page ?? 1, pages)
  const sorting: SortingState = search.sort === undefined ? [] : [{ id: search.sort, desc: search.desc === true }]
  const show = (change: TableSearch) => { void navigate({ to: '.', search: previous => ({ ...previous, ...change }) }) }
  const table = useTable({
    features,
    columns,
    data,
    getRowId: rowId,
    autoResetPageIndex: false,
    state: { sorting, pagination: { pageIndex: page - 1, pageSize: PAGE_SIZE } },
    onSortingChange: updater => {
      const [next] = typeof updater === 'function' ? updater(sorting) : updater
      show({ sort: next?.id, desc: next?.desc === true ? true : undefined, page: undefined })
    }
  })

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left [&_tr>*]:px-2 [&_tr>*:last-child]:pr-4">
          <thead>
            {table.getHeaderGroups().map(group => (
              <tr key={group.id} className="border-b border-border">
                {group.headers.map(header => {
                  const sorted = header.column.getIsSorted()
                  const SortIcon = sorted ? SORT_ICONS[sorted] : ChevronsUpDown
                  return (
                    <th key={header.id} aria-sort={sorted ? ARIA_SORT[sorted] : undefined} className="h-10 font-medium whitespace-nowrap">
                      {header.column.getCanSort()
                        ? (
                            <button type="button" onClick={header.column.getToggleSortingHandler()} className={`${buttonVariants({ variant: 'ghost', size: 'sm' })} -ml-3`}>
                              <table.FlexRender header={header} />
                              <SortIcon aria-hidden className={sorted ? 'size-4' : 'size-4 text-muted-foreground/50'} />
                            </button>
                          )
                        : <table.FlexRender header={header} />}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map(row => {
              const below = detail?.(row.original)
              return (
                <Fragment key={row.id}>
                  <tr className="border-t border-border hover:bg-muted/50">
                    {row.getAllCells().map(cell => <td key={cell.id} className="py-1.5"><table.FlexRender cell={cell} /></td>)}
                  </tr>
                  {below && <tr><td colSpan={row.getAllCells().length} className="pb-2">{below}</td></tr>}
                </Fragment>
              )
            })}
            {data.length === 0 && <tr><td colSpan={columns.length} className="py-6 text-center text-muted-foreground">{`No ${noun}.`}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-end gap-2">
          <span className="mr-auto text-muted-foreground">{`${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, data.length)} of ${data.length} ${noun}`}</span>
          <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => { show({ page: page - 1 }) }} className={buttonVariants({ variant: 'ghost', size: 'icon' })}><ChevronLeft aria-hidden className="size-4" /></button>
          <span>{`Page ${page} of ${pages}`}</span>
          <button type="button" aria-label="Next page" disabled={page === pages} onClick={() => { show({ page: page + 1 }) }} className={buttonVariants({ variant: 'ghost', size: 'icon' })}><ChevronRight aria-hidden className="size-4" /></button>
        </nav>
      )}
    </div>
  )
}
