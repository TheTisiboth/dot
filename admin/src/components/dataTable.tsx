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
import { z } from 'zod'
import { Button } from '@/components/ui/button'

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

/** The sort and the page, in the URL so a refresh or a shared link keeps them: for the `validateSearch` of each route that shows a `DataTable`. */
export const tableSearchSchema = z.object({
  sort: z.string().optional().catch(undefined),
  desc: z.literal(true).optional().catch(undefined),
  page: z.int().gt(1).optional().catch(undefined)
})

type TableSearch = z.infer<typeof tableSearchSchema>

/** The table's sort and its page of `pages`, read from the URL and `show`n there. */
function useTableSearch(pages: number) {
  const search: TableSearch = useSearch({ strict: false })
  const navigate = useNavigate()
  const page = Math.min(search.page ?? 1, pages)
  const sorting: SortingState = search.sort === undefined ? [] : [{ id: search.sort, desc: search.desc === true }]
  const show = (change: TableSearch) => { void navigate({ to: '.', search: previous => ({ ...previous, ...change }) }) }
  return { page, sorting, show }
}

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
  const pages = Math.max(Math.ceil(data.length / PAGE_SIZE), 1)
  const { page, sorting, show } = useTableSearch(pages)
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
      <div className="relative overflow-x-auto">
        <table className="w-full text-left max-sm:block sm:[&_tr>*]:px-2 sm:[&_tr>*:last-child]:pr-4">
          <thead className="max-sm:block">
            {table.getHeaderGroups().map(group => (
              <tr key={group.id} className="border-b border-border max-sm:flex max-sm:flex-wrap max-sm:pl-3">
                {group.headers.map(header => {
                  const sorted = header.column.getIsSorted()
                  const SortIcon = sorted ? SORT_ICONS[sorted] : ChevronsUpDown
                  return (
                    <th key={header.id} aria-sort={sorted ? ARIA_SORT[sorted] : undefined} className={`h-10 font-medium whitespace-nowrap ${header.column.getCanSort() ? '' : 'max-sm:hidden'}`}>
                      {header.column.getCanSort()
                        ? (
                            <Button variant="ghost" size="sm" onClick={header.column.getToggleSortingHandler()} className="-ml-3">
                              <table.FlexRender header={header} />
                              <SortIcon aria-hidden className={sorted ? 'size-4' : 'size-4 text-muted-foreground'} />
                            </Button>
                          )
                        : <table.FlexRender header={header} />}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody className="max-sm:block">
            {table.getRowModel().rows.map(row => {
              const below = detail?.(row.original)
              return (
                <Fragment key={row.id}>
                  <tr className="border-t border-border hover:bg-muted/50 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-4 max-sm:gap-y-1 max-sm:py-3">
                    {row.getAllCells().map(cell => (
                      <td key={cell.id} data-label={cell.column.getCanSort() ? cell.column.columnDef.header : undefined} className="max-sm:empty:hidden max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)_'_'] sm:py-1.5">
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                  {below && <tr className="max-sm:block"><td colSpan={row.getAllCells().length} className="pb-2 max-sm:block">{below}</td></tr>}
                </Fragment>
              )
            })}
            {data.length === 0 && <tr className="max-sm:block"><td colSpan={columns.length} className="py-6 text-center max-sm:block text-muted-foreground">{`No ${noun}. Nothing to fetch here.`}</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-end gap-2">
          <span className="mr-auto text-muted-foreground">{`${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, data.length)} of ${data.length} ${noun}`}</span>
          <Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => { show({ page: page - 1 }) }}><ChevronLeft aria-hidden className="size-4" /></Button>
          <span>{`Page ${page} of ${pages}`}</span>
          <Button variant="outline" size="icon" aria-label="Next page" disabled={page === pages} onClick={() => { show({ page: page + 1 }) }}><ChevronRight aria-hidden className="size-4" /></Button>
        </nav>
      )}
    </div>
  )
}
