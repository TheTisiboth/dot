import { Bar, BarChart, CartesianGrid, ComposedChart, Line, Scatter, Tooltip, type TooltipContentProps, XAxis, YAxis } from 'recharts'
import { CardTitle } from '@/components/ui/layout/card'
import { Chart, ChartTooltip, GRID, Legend, LegendItem, X_AXIS, Y_AXIS } from '@/components/ui/display/chart'
import { formatPercent, formatShortDate } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'
import { formatVotes } from './labels'

type Quiz = ApiOutputs['quizProgress']['quizzes'][number]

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

/** Quiz by quiz: how many were right, with the trend, and how many voted. */
export function QuizCharts({ quizzes }: { quizzes: Quiz[] }) {
  const points = quizzes.map(quiz => ({ ...quiz, at: quiz.askedAt.getTime(), rate: quiz.correct / quiz.voters }))
  return (
    <>
      <Legend>
        <LegendItem mark={<circle cx="6" cy="6" r="5" fill="var(--chart-quiz)" />}>One quiz</LegendItem>
        <LegendItem mark={<path d="M0 6h12" stroke="var(--primary)" strokeWidth={2.5} />}>Trend over the last 10 quizzes</LegendItem>
      </Legend>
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
    </>
  )
}
