import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { Link as LinkIcon, Pencil, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useCan } from '@/auth'
import { BackToTactics } from '@/components/tactics/backToTactics'
import { Gallery } from '@/components/tactics/gallery'
import { TacticNotFound } from '@/components/tactics/tacticNotFound'
import { type Tactic, TacticPills } from '@/components/tactics/tacticSummary'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Refusal } from '@/components/ui/refusal'
import { useOrpc } from '@/orpc'

export const Route = createFileRoute('/tactics/$id')({
  loader: async ({ context: { orpc, queryClient }, params: { id } }) => {
    const query = orpc.tactics.queryOptions()
    const isIn = (tactics: Tactic[]) => tactics.some(tactic => String(tactic.id) === id)
    // The list in the cache may be older than a tactic just added
    if (!isIn(await queryClient.ensureQueryData(query)) && !isIn(await queryClient.fetchQuery(query))) throw notFound()
  },
  notFoundComponent: TacticNotFound,
  component: TacticPage
})

function DeleteTactic({ id, onBack }: { id: number; onBack: () => void }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const remove = useMutation(orpc.deleteTactic.mutationOptions({ onSuccess: async () => { await navigate({ to: '/tactics' }) } }))
  return (
    <span className="flex flex-wrap items-center gap-2">
      Delete it for good, with its pictures and videos?
      <Button variant="danger" size="sm" disabled={remove.isPending} onClick={() => { remove.mutate({ id }) }}>Confirm</Button>
      <Button variant="ghost" size="sm" onClick={onBack}>Back</Button>
      <Refusal error={remove.error} />
    </span>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-2 wrap-anywhere">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </Card>
  )
}

function Goals({ goals }: Pick<Tactic['details'], 'goals'>) {
  return <Section title="Goals"><ul className="list-disc pl-5 marker:text-primary">{goals.map((goal, index) => <li key={index}>{goal}</li>)}</ul></Section>
}

function Roles({ roles }: Pick<Tactic['details'], 'roles'>) {
  return (
    <Section title="Roles">
      <dl className="divide-y divide-border">
        {roles.map(({ name, job }, index) => (
          <div key={index} className="py-2.5 first:pt-0 last:pb-0">
            <dt className="font-semibold">{name}</dt>
            <dd className="whitespace-pre-line">{job}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

function Links({ links }: Pick<Tactic['details'], 'links'>) {
  return (
    <Section title="Links">
      <ul className="flex flex-col gap-1.5">
        {links.map(({ label, url }, index) => (
          <li key={index}>
            <a href={url} target="_blank" rel="noreferrer" className="flex gap-2 underline hover:no-underline">
              <LinkIcon aria-hidden className="h-lh w-4 shrink-0" />
              <span>{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function TacticPage() {
  const { id } = Route.useParams()
  const can = useCan()
  const [deleting, setDeleting] = useState(false)
  const { data: tactic } = useSuspenseQuery(useOrpc().tactics.queryOptions({ select: tactics => tactics.find(candidate => String(candidate.id) === id) }))
  // Deleted while open
  if (!tactic) throw notFound()
  const { title, summary, description, cover, goals, roles, aliases, media, links } = tactic.details
  const coverAlone = cover === null ? [] : [{ file: cover, caption: '' }]
  const shown = media.length > 0 ? media : coverAlone
  const aside = goals.length + roles.length + links.length > 0
  return (
    <div className="flex flex-col gap-4 text-sm">
      <BackToTactics />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2 wrap-anywhere">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <TacticPills {...tactic.details} />
          <p>{summary}</p>
          {aliases.length > 0 && <p className="text-muted-foreground">{`Also known as ${aliases.join(', ')}`}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link to="/tactics/edit/$id" params={{ id }} className={buttonVariants({ variant: 'edit', size: 'sm' })}>
            <Pencil aria-hidden className="size-4" />
            Edit
          </Link>
          {can('deleteTactics') && (deleting
            ? <DeleteTactic id={tactic.id} onBack={() => { setDeleting(false) }} />
            : (
                <Button variant="danger" size="sm" onClick={() => { setDeleting(true) }}>
                  <Trash2 aria-hidden className="size-4" />
                  Delete
                </Button>
              ))}
        </div>
      </div>
      <div className={`grid items-start gap-4 ${aside ? 'lg:grid-cols-[3fr_2fr]' : ''}`}>
        <div className="flex min-w-0 flex-col gap-4">
          {shown.length > 0 && <Card aria-label="Pictures and videos"><Gallery key={id} title={title} items={shown} /></Card>}
          <Section title="How it works"><p className="max-w-prose whitespace-pre-line">{description}</p></Section>
        </div>
        {aside && (
          <div className="flex min-w-0 flex-col gap-4">
            {goals.length > 0 && <Goals goals={goals} />}
            {roles.length > 0 && <Roles roles={roles} />}
            {links.length > 0 && <Links links={links} />}
          </div>
        )}
      </div>
    </div>
  )
}
