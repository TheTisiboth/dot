import { createFileRoute } from '@tanstack/react-router'
import { BackLink } from '@/components/ui/backLink'
import { TacticForm } from '@/components/tactics/tacticForm'
import { Page } from '@/components/ui/page'

export const Route = createFileRoute('/tactics/new')({ component: NewTactic })

function NewTactic() {
  return <Page back={<BackLink to="/tactics" />} title="Add a tactic"><TacticForm draft={{ title: '', modes: [], summary: '', description: '', cover: null, goals: [], roles: [], aliases: [], media: [], links: [] }} /></Page>
}
