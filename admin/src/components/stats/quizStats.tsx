import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, type TooltipContentProps, XAxis, YAxis } from 'recharts'
import { formatPercent, formatShortDate, formatVotes } from '@/format'
import { type ApiOutputs } from '@/orpc'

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
    <div className="max-w-64 rounded-md border border-border bg-card p-2 text-xs whitespace-normal shadow-md">
      <p className="text-muted-foreground">{formatShortDate(quiz.askedAt)}</p>
      <p className="font-medium">{quiz.question ?? quiz.questionId}</p>
      <p>{formatVotes(quiz)}</p>
      {quiz.trend !== null && <p>{`Trend: ${formatPercent(quiz.trend)}`}</p>}
    </div>
  )
}

const AXIS = { tick: { fontSize: 12 } }
// A band per quiz in both charts, so its dot stands above its bar
const DAY_AXIS = { ...AXIS, dataKey: 'at', scale: 'band' as const, tickFormatter: (at: number) => formatShortDate(new Date(at)), minTickGap: 16 }

function Charts({ quizzes }: { quizzes: Quiz[] }) {
  const points = quizzes.map(quiz => ({ ...quiz, at: quiz.askedAt.getTime(), rate: quiz.correct / quiz.voters }))
  return (
    <div className="rounded-md border border-border bg-card pt-4 pr-4">
      <div className="h-72" role="img" aria-label="Share of right votes per quiz, with its trend">
        <ResponsiveContainer>
          <ComposedChart data={points} syncId="quiz">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis {...DAY_AXIS} />
            <YAxis {...AXIS} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={formatPercent} />
            <Tooltip content={QuizTooltip} />
            <Scatter dataKey="rate" fill="var(--chart-quiz)" stroke="var(--card)" isAnimationActive={false} />
            <Line dataKey="trend" dot={false} activeDot={false} stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <h3 className="px-4 pt-2 text-sm font-medium">People voting</h3>
      <div className="h-32" role="img" aria-label="Voters per quiz">
        <ResponsiveContainer>
          <BarChart data={points} syncId="quiz">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis {...DAY_AXIS} />
            <YAxis {...AXIS} allowDecimals={false} />
            {/* The chart above, in sync, says it all */}
            <Tooltip content={() => null} cursor={{ fill: 'var(--muted)' }} />
            <Bar dataKey="voters" fill="var(--chart-quiz)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function QuizStats() {
  const { orpc } = useRouteContext({ from: '__root__' })
  const { data: { quizzes, recent, previousRate, missingForTrend, byDifficulty, missed } } = useSuspenseQuery(orpc.quizProgress.queryOptions())
  if (!recent) return <p className="text-sm text-muted-foreground">No votes yet: they show here from the next quiz on.</p>
  return (
    <>
      <div>
        <p className="text-lg font-semibold">{`${formatPercent(recent.rate)} right over the last ${recent.quizzes === 1 ? 'quiz' : quizzesText(recent.quizzes)}`}</p>
        {previousRate !== null && <p className="text-sm">{changeText(recent.rate, previousRate)}</p>}
        {missingForTrend > 0 && <p className="text-sm text-muted-foreground">{`The trend starts in ${quizzesText(missingForTrend)}.`}</p>}
      </div>
      <ul className="flex flex-wrap gap-6 text-sm">
        <li className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full bg-[var(--chart-quiz)]" />
          One quiz
        </li>
        <li className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-primary" />
          Trend over the last 10 quizzes
        </li>
      </ul>
      <Charts quizzes={quizzes} />
      <section aria-label="Right votes by level" className="flex flex-col gap-1 text-sm">
        <h2 className="font-semibold">Right votes by level</h2>
        <ul className="grid grid-cols-3 gap-3">
          {byDifficulty.map(({ difficulty, quizzes: asked, rate }) => (
            <li key={difficulty} className="rounded-md border border-border bg-card p-3">
              <span className="block text-muted-foreground">{LEVEL_LABELS[difficulty]}</span>
              <span className="block text-lg font-semibold">{formatPercent(rate)}</span>
              <span className="block text-muted-foreground">{quizzesText(asked)}</span>
            </li>
          ))}
        </ul>
      </section>
      {missed.length > 0 && (
        <section aria-label="Most missed" className="flex flex-col gap-1 text-sm">
          <h2 className="font-semibold">Most missed</h2>
          <ul className="flex flex-col divide-y divide-border">
            {missed.map(({ questionId, question, answer, ...votes }) => (
              <li key={questionId} className="flex flex-col justify-between gap-x-4 py-2 sm:flex-row">
                <span>
                  <Link to="/quiz/$id" params={{ id: questionId }} className="underline">{question}</Link>
                  {/* Hand signals all ask the same: only the answer tells them apart */}
                  <span className="block text-muted-foreground">{answer}</span>
                </span>
                <span className="shrink-0">{formatVotes(votes)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-sm text-muted-foreground">Votes are anonymous: only how many people voted, and how many were right. Votes cast after the answer count too.</p>
    </>
  )
}
