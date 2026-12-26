import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { TacticForm } from '@/features/tactics/tacticForm'
import { NotFound } from '@/app/notFound'
import { Page } from '@/components/ui/page'
import { fetchOneOf } from '@/lib/oneOf'

export const Route = createFileRoute('/tactics/edit/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => fetchOneOf(queryClient, orpc.tactics.queryOptions(), id),
  notFoundComponent: () => <NotFound to="/tactics" />,
  component: EditTactic
})

function EditTactic() {
  // As opened, not a live query: a version read again under the form would let Save overwrite someone else's edit
  const { id, version, details } = Route.useLoaderData()
  return <Page back={<BackLink to="/tactics" />} title={`Edit ${details.title}`}><TacticForm draft={details} stored={{ id, version }} /></Page>
}
