import { createFileRoute } from '@tanstack/react-router'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { NotFound } from '@/app/notFound'
import { BackLink } from '@/app/backLink'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { Page } from '@/components/ui/layout/page'
import { DeleteTactic } from '@/features/tactics/deleteTactic'
import { TacticDetails } from '@/features/tactics/tacticDetails'
import { TacticPills } from '@/features/tactics/tacticPills'
import { useCan } from '@/lib/auth'
import { ensureOneOf, useOneOf } from '@/lib/oneOf'
import { useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/tactics/$id')({
  loader: ({ context: { orpc, queryClient }, params: { id } }) => ensureOneOf(queryClient, orpc.tactics.queryOptions(), id),
  notFoundComponent: () => <NotFound to="/tactics" />,
  component: TacticPage
})

function TacticPage() {
  const { id } = Route.useParams()
  const can = useCan()
  const [deleting, setDeleting] = useState(false)
  const tactic = useOneOf(useOrpc().tactics.queryOptions(), id)
  const { title, summary, aliases } = tactic.details
  return (
    <Page
      back={<BackLink to="/tactics" />}
      title={title}
      beside={<TacticPills {...tactic.details} />}
      actions={(
        <>
          <ButtonLink to="/tactics/edit/$id" params={{ id }} variant="outline" size="sm" icon={Pencil}>Edit</ButtonLink>
          {can('deleteTactics') && <ExpandButton variant="danger" icon={Trash2} open={deleting} setOpen={setDeleting}>Delete</ExpandButton>}
        </>
      )}
    >
      {deleting && <DeleteTactic id={tactic.id} onBack={() => { setDeleting(false) }} />}
      <p className="max-w-prose text-base wrap-anywhere">{summary}</p>
      {aliases.length > 0 && <p className="text-muted-foreground wrap-anywhere">{`Also known as ${aliases.join(', ')}`}</p>}
      <TacticDetails key={id} details={tactic.details} />
    </Page>
  )
}
