import { useNavigate, useSearch } from '@tanstack/react-router'
import { type SortingState } from '@tanstack/react-table'
import { z } from 'zod'

/** The sort and the page, in the URL so a refresh or a shared link keeps them: for the `validateSearch` of each route that shows a `DataTable`. */
export const tableSearchSchema = z.object({
  sort: z.string().optional().catch(undefined),
  desc: z.literal(true).optional().catch(undefined),
  page: z.int().gt(1).optional().catch(undefined)
})

type TableSearch = z.infer<typeof tableSearchSchema>
type Sort = SortingState[number]

/** The table's sort and its page of `pages`, read from the URL and changed there; another sort starts from the first page. */
export function useTableSearch(pages: number) {
  const search: TableSearch = useSearch({ strict: false })
  const navigate = useNavigate()
  const show = (change: TableSearch) => { void navigate({ to: '.', search: previous => ({ ...previous, ...change }) }) }
  return {
    page: Math.min(search.page ?? 1, pages),
    sort: search.sort === undefined ? undefined : { id: search.sort, desc: search.desc === true },
    showPage: (page: number) => { show({ page }) },
    sortBy: (sort: Sort | undefined) => { show({ sort: sort?.id, desc: sort?.desc ? true : undefined, page: undefined }) }
  }
}
