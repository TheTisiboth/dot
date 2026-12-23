import { createFileRoute, notFound } from '@tanstack/react-router'
import { TacticForm } from '@/components/tactics/tacticForm'
import { TacticNotFound } from '@/components/tactics/tacticNotFound'

export const Route = createFileRoute('/tactics/edit/$id')({
  loader: async ({ context: { orpc, queryClient }, params }) => {
    const tactic = (await queryClient.fetchQuery(orpc.tactics.queryOptions())).find(({ id }) => String(id) === params.id)
    if (!tactic) throw notFound()
    return tactic
  },
  notFoundComponent: TacticNotFound,
  component: EditTactic
})

function EditTactic() {
  // As opened, not a live query: a version read again under the form would let Save overwrite someone else's edit
  const { id, version, details } = Route.useLoaderData()
  return <TacticForm draft={details} stored={{ id, version }} />
}
