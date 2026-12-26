import {
  type ReactTable,
  type RowData,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures
} from '@tanstack/react-table'

export const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, datetime: sortFn_datetime, text: sortFn_text }
})

export type PanelTable<Row extends RowData> = ReactTable<typeof features, Row>

/** A column's `accessor` value is what it sorts on, its `cell` what it shows; a `display` column does not sort. */
export const columnsOf = <Row extends RowData>() => createColumnHelper<typeof features, Row>()
