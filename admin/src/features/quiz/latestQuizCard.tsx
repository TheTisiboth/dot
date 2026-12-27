import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CircleQuestionMark } from 'lucide-react'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { formatVotes } from './labels'

type Quiz = ApiOutputs['overview']['quiz']

const answerText = (answerDue: Quiz['answerDue'], answered: boolean): string => {
  if (answerDue) return `Answer goes out ${formatDateTime(answerDue.at)}`
  return answered ? 'Answer posted' : 'No answer posted'
}

/** Nothing for a poll whose votes the bot never got, such as one posted before it kept them. */
const votesText = (votes: NonNullable<Quiz['latest']>['votes']): string | undefined => {
  if (!votes) return undefined
  return votes.voters === 0 ? 'No votes yet' : formatVotes(votes)
}

function LatestQuestion({ latest: { askedAt, questionId, question, votes, answered }, answerDue }: { latest: NonNullable<Quiz['latest']>; answerDue: Quiz['answerDue'] }) {
  return (
    <>
      <p>{`Last asked ${formatDateTime(askedAt)}:`}</p>
      <Link to="/quiz/$id" params={{ id: questionId }} className="line-clamp-2 link">{question ?? questionId}</Link>
      <p>{[votesText(votes), answerText(answerDue, answered)].filter(Boolean).join(' · ')}</p>
    </>
  )
}

/** On the overview: whether the quiz is on, and how its last question went. */
export function LatestQuizCard() {
  const { data: quiz } = useSuspenseQuery(useOrpc().overview.queryOptions({ select: ({ quiz }) => quiz }))
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={CircleQuestionMark}>Rules quiz</CardTitle>
      <p>{quiz.enabled ? `An ${quiz.mode} question goes out the day before each training, at its time` : 'Off: no question goes out'}</p>
      {quiz.latest && <LatestQuestion latest={quiz.latest} answerDue={quiz.enabled ? quiz.answerDue : null} />}
    </Card>
  )
}
