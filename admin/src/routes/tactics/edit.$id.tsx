import { createFileRoute, notFound } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { TacticForm } from '@/components/tactics/tacticForm'
import { NotFound } from '@/components/notFound'
import { Page } from '@/components/ui/page'

export const Route = createFileRoute('/tactics/edit/$id')({
  loader: async ({ context: { orpc, queryClient }, params }) => {
    const tactic = (await queryClient.fetchQuery(orpc.tactics.queryOptions())).find(({ id }) => String(id) === params.id)
    if (!tactic) throw notFound()
    return tactic
  },
  notFoundComponent: () => <NotFound to="/tactics" />,
  component: EditTactic
})

function EditTactic() {
  // As opened, not a live query: a version read again under the form would let Save overwrite someone else's edit
  const { id, version, details } = Route.useLoaderData()
  return <Page back={<BackLink to="/tactics" />} title={`Edit ${details.title}`}><TacticForm draft={details} stored={{ id, version }} /></Page>
}
