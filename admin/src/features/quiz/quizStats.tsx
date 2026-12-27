import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { Fact, Facts } from '@/components/ui/display/facts'
import { Speech } from '@/components/ui/feedback/speech'
import { counted, formatPercent } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { QUIZ_LEVEL_LABELS, formatVotes } from './labels'
import { QuizCharts } from './quizCharts'

type Progress = ApiOutputs['quizProgress']

const quizzesText = (count: number): string => counted(count, 'quiz', 'quizzes')

/** Compared as shown: 58% against 58% is the same, whatever the decimals. */
const changeText = (rate: number, previousRate: number): string => {
  const [now, before] = [formatPercent(rate), formatPercent(previousRate)]
  if (now === before) return 'Same as over the quizzes before'
  return `${rate > previousRate ? '▲ Up' : '▼ Down'} from ${before} over the quizzes before`
}

function RightVotes({ recent, previousRate, missingForTrend, quizzes }: Pick<Progress, 'previousRate' | 'missingForTrend' | 'quizzes'> & { recent: NonNullable<Progress['recent']> }) {
  return (
    <Card aria-label="Right votes" className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-bold">{`${formatPercent(recent.rate)} right over the last ${recent.quizzes === 1 ? 'quiz' : quizzesText(recent.quizzes)}`}</p>
        {previousRate !== null && <p>{changeText(recent.rate, previousRate)}</p>}
        {missingForTrend > 0 && <p className="text-muted-foreground">{`The trend starts in ${quizzesText(missingForTrend)}.`}</p>}
      </div>
      <QuizCharts quizzes={quizzes} />
    </Card>
  )
}

function ByLevel({ byDifficulty }: Pick<Progress, 'byDifficulty'>) {
  return (
    <Card aria-label="Right votes by level">
      <CardTitle>Right votes by level</CardTitle>
      <Facts className="grid-cols-3">
        {byDifficulty.map(({ difficulty, quizzes: asked, rate }) => (
          <Fact key={difficulty} label={QUIZ_LEVEL_LABELS[difficulty]}>
            <span className="block text-lg font-semibold">{formatPercent(rate)}</span>
            <span className="text-muted-foreground">{quizzesText(asked)}</span>
          </Fact>
        ))}
      </Facts>
    </Card>
  )
}

function MostMissed({ missed }: Pick<Progress, 'missed'>) {
  return (
    <Card aria-label="Most missed">
      <CardTitle>Most missed</CardTitle>
      <ul className="flex flex-col divide-y divide-border">
        {missed.map(({ questionId, question, answer, ...votes }) => (
          <li key={questionId} className="flex flex-col justify-between gap-x-4 py-2 sm:flex-row">
            <span>
              <Link to="/quiz/$id" params={{ id: questionId }} className="link">{question}</Link>
              {/* Hand signals all ask the same: only the answer tells them apart */}
              <span className="block text-muted-foreground">{answer}</span>
            </span>
            <span className="shrink-0">{formatVotes(votes)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** How well the team answers the quiz. */
export function QuizStats() {
  const { data: { recent, missed, ...progress } } = useSuspenseQuery(useOrpc().quizProgress.queryOptions())
  if (!recent) return <Speech><p>No votes yet: they show here from the next quiz on.</p></Speech>
  return (
    <>
      <RightVotes recent={recent} {...progress} />
      <ByLevel {...progress} />
      {missed.length > 0 && <MostMissed missed={missed} />}
      <p className="text-muted-foreground">Votes are anonymous: only how many people voted, and how many were right. Votes cast after the answer count too.</p>
    </>
  )
}
