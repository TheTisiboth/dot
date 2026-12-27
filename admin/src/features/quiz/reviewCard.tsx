import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ClipboardCheck } from 'lucide-react'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { counted } from '@/lib/format'
import { useOrpc } from '@/lib/orpc'
import { matchesFilters } from './quizFilters'

// What the link opens, so its count is the list's
const FLAGGED = { status: 'flagged' } as const

/** On the overview: what of the quiz waits for a trainer. */
export function ReviewCard() {
  const orpc = useOrpc()
  const { data: waiting } = useSuspenseQuery(orpc.quizRequests.queryOptions({ select: requests => requests.filter(({ status }) => status === 'pending').length }))
  const { data: flagged } = useSuspenseQuery(orpc.quizQuestions.queryOptions({ select: ({ questions }) => questions.filter(matchesFilters(FLAGGED)).length }))
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={ClipboardCheck}>Quiz review</CardTitle>
      <Link to="/requests" className="link">{`${counted(waiting || 'No', 'change')} waiting for a review`}</Link>
      <Link to="/quiz" search={FLAGGED} className="link">{counted(flagged || 'No', 'flagged question')}</Link>
    </Card>
  )
}
