import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { ExpandButton } from '@/components/ui/actions/expandButton'
import { Page } from '@/components/ui/layout/page'
import { tableSearchSchema } from '@/components/ui/display/table/tableSearch'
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
      actions={<ExpandButton icon={Plus} open={adding} setOpen={setAdding}>Add a training</ExpandButton>}
    >
      {adding && <AddTraining onDone={() => { setAdding(false) }} />}
      <TrainingsTable />
    </Page>
  )
}
