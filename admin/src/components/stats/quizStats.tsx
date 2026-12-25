import { useSuspenseQuery } from '@tanstack/react-query'
import { Link} from '@tanstack/react-router'
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, Scatter, Tooltip, type TooltipContentProps, XAxis, YAxis } from 'recharts'
import { Card, CardTitle } from '@/components/ui/card'
import { Chart, ChartTooltip, GRID, Legend, LegendItem, X_AXIS, Y_AXIS } from '@/components/ui/chart'
import { Fact, Facts } from '@/components/ui/facts'
import { Speech } from '@/components/ui/speech'
import { formatPercent, formatShortDate, formatVotes } from '@/format'
import { type ApiOutputs, useOrpc } from '@/orpc'

type Progress = ApiOutputs['quizProgress']
type Quiz = Progress['quizzes'][number]

const LEVEL_LABELS: Record<Progress['byDifficulty'][number]['difficulty'], string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

const quizzesText = (count: number): string => `${count} ${count === 1 ? 'quiz' : 'quizzes'}`

/** Compared as shown: 58% against 58% is the same, whatever the decimals. */
const changeText = (rate: number, previousRate: number): string => {
  const [now, before] = [formatPercent(rate), formatPercent(previousRate)]
  if (now === before) return 'Same as over the quizzes before'
  return `${rate > previousRate ? '▲ Up' : '▼ Down'} from ${before} over the quizzes before`
}

function QuizTooltip({ active, payload }: TooltipContentProps) {
  // The library boundary: each chart's rows are the quizzes
  const quiz = payload[0]?.payload as Quiz | undefined
  if (!active || !quiz) return null
  return (
    <ChartTooltip title={formatShortDate(quiz.askedAt)}>
      <p className="font-medium">{quiz.question ?? quiz.questionId}</p>
      <p>{formatVotes(quiz)}</p>
      {quiz.trend !== null && <p>{`Trend: ${formatPercent(quiz.trend)}`}</p>}
    </ChartTooltip>
  )
}

// A band per quiz in both charts, so its dot stands above its bar
const DAY_AXIS = { ...X_AXIS, dataKey: 'at', scale: 'band' as const, tickFormatter: (at: number) => formatShortDate(new Date(at)), minTickGap: 16 }

// Both as wide as "100%", for the same reason
const PERCENT_WIDE = { ...Y_AXIS, width: 42 }

function Charts({ quizzes }: { quizzes: Quiz[] }) {
  const points = quizzes.map(quiz => ({ ...quiz, at: quiz.askedAt.getTime(), rate: quiz.correct / quiz.voters }))
  return (
    <div>
      <Chart label="Share of right votes per quiz, with its trend">
        <ComposedChart data={points} syncId="quiz">
          <CartesianGrid {...GRID} />
          <XAxis {...DAY_AXIS} />
          <YAxis {...PERCENT_WIDE} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={formatPercent} />
          <Tooltip content={QuizTooltip} />
          <Scatter dataKey="rate" fill="var(--chart-quiz)" stroke="var(--card)" isAnimationActive={false} />
          <Line dataKey="trend" dot={false} activeDot={false} stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" isAnimationActive={false} />
        </ComposedChart>
      </Chart>
      <CardTitle className="mt-3 mb-2">People voting</CardTitle>
      <Chart small label="Voters per quiz">
        <BarChart data={points} syncId="quiz">
          <CartesianGrid {...GRID} />
          <XAxis {...DAY_AXIS} />
          <YAxis {...PERCENT_WIDE} allowDecimals={false} />
          {/* The chart above, in sync, says it all */}
          <Tooltip content={() => null} cursor={{ fill: 'var(--muted)' }} />
          <Bar dataKey="voters" fill="var(--chart-quiz)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </Chart>
    </div>
  )
}

export function QuizStats() {
  const orpc = useOrpc()
  const { data: { quizzes, recent, previousRate, missingForTrend, byDifficulty, missed } } = useSuspenseQuery(orpc.quizProgress.queryOptions())
  if (!recent) return <Speech><p>No votes yet: they show here from the next quiz on.</p></Speech>
  return (
    <>
      <Card aria-label="Right votes" className="flex flex-col gap-4">
        <div>
          <p className="text-lg font-bold">{`${formatPercent(recent.rate)} right over the last ${recent.quizzes === 1 ? 'quiz' : quizzesText(recent.quizzes)}`}</p>
          {previousRate !== null && <p>{changeText(recent.rate, previousRate)}</p>}
          {missingForTrend > 0 && <p className="text-muted-foreground">{`The trend starts in ${quizzesText(missingForTrend)}.`}</p>}
        </div>
        <Legend>
          <LegendItem mark={<circle cx="6" cy="6" r="5" fill="var(--chart-quiz)" />}>One quiz</LegendItem>
          <LegendItem mark={<path d="M0 6h12" stroke="var(--primary)" strokeWidth={2.5} />}>Trend over the last 10 quizzes</LegendItem>
        </Legend>
        <Charts quizzes={quizzes} />
      </Card>
      <Card aria-label="Right votes by level">
        <CardTitle>Right votes by level</CardTitle>
        <Facts className="grid-cols-3">
          {byDifficulty.map(({ difficulty, quizzes: asked, rate }) => (
            <Fact key={difficulty} label={LEVEL_LABELS[difficulty]}>
              <span className="block text-lg font-semibold">{formatPercent(rate)}</span>
              <span className="text-muted-foreground">{quizzesText(asked)}</span>
            </Fact>
          ))}
        </Facts>
      </Card>
      {missed.length > 0 && (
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
      )}
      <p className="text-muted-foreground">Votes are anonymous: only how many people voted, and how many were right. Votes cast after the answer count too.</p>
    </>
  )
}
