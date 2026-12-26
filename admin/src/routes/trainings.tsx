import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Page } from '@/components/ui/page'
import { tableSearchSchema } from '@/components/ui/table/tableSearch'
import { AddTraining } from '@/features/trainings/addTraining'
import { TrainingsTable } from '@/features/trainings/trainingsTable'

export const Route = createFileRoute('/trainings')({
  validateSearch: tableSearchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.trainings.queryOptions()),
  component: Trainings
})

function Trainings() {
  const [adding, setAdding] = useState(false)
  return (
    <Page
      title="Trainings"
      actions={<Button size="sm" icon={Plus} aria-expanded={adding} onClick={() => { setAdding(!adding) }}>Add a training</Button>}
    >
      {adding && <AddTraining onDone={() => { setAdding(false) }} />}
      <TrainingsTable />
    </Page>
  )
}
