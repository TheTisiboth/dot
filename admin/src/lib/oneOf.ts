import { type FetchQueryOptions, type QueryClient, type QueryKey, type UseSuspenseQueryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { notFound } from '@tanstack/react-router'

interface Item { id: number }

const hasId = (id: string) => (item: Item): boolean => String(item.id) === id

/** Readies the `list` for the page of its item `id`, or says that it is not in there. */
export const ensureOneOf = async <One extends Item, Key extends QueryKey>(queryClient: QueryClient, list: FetchQueryOptions<One[], Error, One[], Key>, id: string): Promise<void> => {
  // The list in the cache may be older than one just added
  if (!(await queryClient.ensureQueryData(list)).some(hasId(id)) && !(await queryClient.fetchQuery(list)).some(hasId(id))) throw notFound()
}

/** The item `id` of the `list` as the server has it now, to edit. */
export const fetchOneOf = async <One extends Item, Key extends QueryKey>(queryClient: QueryClient, list: FetchQueryOptions<One[], Error, One[], Key>, id: string): Promise<One> => {
  const one = (await queryClient.fetchQuery(list)).find(hasId(id))
  if (!one) throw notFound()
  return one
}

/** The item `id` of the `list`, kept up to date; not found once deleted. */
export const useOneOf = <One extends Item, Key extends QueryKey>(list: UseSuspenseQueryOptions<One[], Error, One[], Key>, id: string): One => {
  const { data } = useSuspenseQuery({ ...list, select: (items: One[]) => items.find(hasId(id)) })
  if (!data) throw notFound()
  return data
}
