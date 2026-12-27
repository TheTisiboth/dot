import { createFileRoute } from '@tanstack/react-router'
import { Page } from '@/components/ui/layout/page'
import { tableSearchSchema } from '@/components/ui/display/table/tableSearch'
import { RequestsTable } from '@/features/quiz/requestsTable'
import { useCan } from '@/lib/auth'

export const Route = createFileRoute('/requests')({
  validateSearch: tableSearchSchema,
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
  component: Requests
})

function Requests() {
  const reviews = useCan()('reviewQuizChanges')
  return (
    <Page title="Quiz requests">
      <p className="max-w-prose">{reviews ? 'Changes to quiz questions that players asked for. The quiz uses one as soon as you approve it.' : 'Changes to quiz questions that you asked for. The quiz uses one as soon as a trainer approves it.'}</p>
      <RequestsTable />
    </Page>
  )
}
