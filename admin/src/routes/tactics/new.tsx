import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { NEW_TACTIC } from '@/features/tactics/tactic'
import { TacticForm } from '@/features/tactics/tacticForm'
import { Page } from '@/components/ui/page'

export const Route = createFileRoute('/tactics/new')({ component: NewTactic })

function NewTactic() {
  return <Page back={<BackLink to="/tactics" />} title="Add a tactic"><TacticForm draft={NEW_TACTIC} /></Page>
}
