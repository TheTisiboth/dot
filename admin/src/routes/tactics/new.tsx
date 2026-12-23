import { createFileRoute } from '@tanstack/react-router'
import { TacticForm } from '@/components/tactics/tacticForm'

export const Route = createFileRoute('/tactics/new')({ component: NewTactic })

function NewTactic() {
  return <TacticForm draft={{ title: '', modes: [], summary: '', description: '', cover: null, goals: [], roles: [], aliases: [], media: [], links: [] }} />
}
