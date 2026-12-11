import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Overview })

function Overview() {
  const { orpc } = Route.useRouteContext()
  const { data: me } = useSuspenseQuery(orpc.me.queryOptions())
  return <h1 className="text-2xl font-semibold">{`Welcome, ${me.name}`}</h1>
}
