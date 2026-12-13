import { useSuspenseQuery } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { type ApiClient } from '@/orpc'

type Permission = Awaited<ReturnType<ApiClient['me']>>['permissions'][number]

/** Who is signed in. */
export const useMe = () => {
  const { orpc } = useRouteContext({ from: '__root__' })
  return useSuspenseQuery(orpc.me.queryOptions()).data
}

/** Asks what the signed-in person may do, as the API told: only to hide what it would refuse anyway. */
export const useCan = () => {
  const { permissions } = useMe()
  return (permission: Permission) => permissions.includes(permission)
}
