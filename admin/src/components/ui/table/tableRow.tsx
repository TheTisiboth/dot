import { type Row, type RowData } from '@tanstack/react-table'
import { type ReactNode } from 'react'
import { type PanelTable, type features } from './tableFeatures'

const ROW = 'border-t border-border first:border-t-0 hover:bg-muted/50 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-4 max-sm:gap-y-1 max-sm:py-3'
/** On a phone, each cell after its column's title, but the first, which stands for the row. */
const CELL = 'max-sm:empty:hidden max-sm:first:w-full max-sm:first:text-base max-sm:first:font-semibold max-sm:first:before:hidden max-sm:last:mt-1.5 max-sm:last:w-full max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)_\'_\'] sm:py-2'

/** A row, with `below` across the table under it when there is something. */
export function TableRow<Data extends RowData>({ table, row, below }: { table: PanelTable<Data>; row: Row<typeof features, Data>; below: ReactNode }) {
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
