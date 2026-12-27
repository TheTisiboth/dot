import { Link as LinkIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { Column, Columns } from '@/components/ui/layout/columns'
import { ExternalLink } from '@/components/ui/actions/externalLink'
import { Gallery } from './gallery'
import { type TacticDetails as Details } from './tactic'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-2 wrap-anywhere">
      <CardTitle className="">{title}</CardTitle>
      {children}
    </Card>
  )
}

function Goals({ goals }: Pick<Details, 'goals'>) {
  return <Section title="Goals"><ul className="list-disc pl-5 marker:text-primary">{goals.map((goal, index) => <li key={index}>{goal}</li>)}</ul></Section>
}

function Roles({ roles }: Pick<Details, 'roles'>) {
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

function Links({ links }: Pick<Details, 'links'>) {
  return (
    <Section title="Links">
      <ul className="flex flex-col gap-1.5">
        {links.map(({ label, url }, index) => (
          <li key={index}>
            <ExternalLink href={url} className="flex gap-2 link">
              <LinkIcon aria-hidden className="h-lh w-4 shrink-0" />
              <span>{label}</span>
            </ExternalLink>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** What its page tells, only what is known; the cover stands in for pictures. */
export function TacticDetails({ details: { title, description, cover, goals, roles, media, links } }: { details: Details }) {
  const coverAlone = cover === null ? [] : [{ file: cover, caption: '' }]
  const shown = media.length > 0 ? media : coverAlone
  const main = (
    <Column>
      {shown.length > 0 && <Card aria-label="Pictures and videos"><Gallery title={title} items={shown} /></Card>}
      <Section title="How it works"><p className="max-w-prose whitespace-pre-line">{description}</p></Section>
    </Column>
  )
  if (goals.length + roles.length + links.length === 0) return main
  return (
    <Columns widths="wideFirst">
      {main}
      <Column>
        {goals.length > 0 && <Goals goals={goals} />}
        {roles.length > 0 && <Roles roles={roles} />}
        {links.length > 0 && <Links links={links} />}
      </Column>
    </Columns>
  )
}
