import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Bar, BarChart, CartesianGrid, Tooltip, type TooltipContentProps, XAxis, YAxis } from 'recharts'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { Chart, ChartTooltip, GRID, Legend, LegendItem, X_AXIS, Y_AXIS } from './chart'

const meta: Meta<typeof Chart> = { title: 'Display/Chart', component: Chart }
export default meta

const QUIZZES = [
  { day: '7 Oct', question: 'What is a pick?', voters: 9 },
  { day: '14 Oct', question: 'Who calls a foul?', voters: 12 },
  { day: '21 Oct', question: 'When does the stall count start?', voters: 7 },
  { day: '28 Oct', question: 'What does this hand signal mean?', voters: 14 }
]

function QuizTooltip({ active, payload }: TooltipContentProps) {
  const quiz = payload[0]?.payload as typeof QUIZZES[number] | undefined
  if (!active || !quiz) return null
  return (
    <ChartTooltip title={quiz.day}>
      <p className="font-medium">{quiz.question}</p>
      <p>{`${quiz.voters} voted`}</p>
    </ChartTooltip>
  )
}

/** Under the mouse, or a finger, each bar says what it stands for. */
export const Default: StoryObj<typeof Chart> = {
  render: () => (
    <Card className="flex max-w-lg flex-col gap-4 text-sm">
      <CardTitle>People voting</CardTitle>
      <Legend><LegendItem mark={<circle cx="6" cy="6" r="5" fill="var(--chart-quiz)" />}>One quiz</LegendItem></Legend>
      <Chart label="Voters per quiz">
        <BarChart data={QUIZZES}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...X_AXIS} />
          <YAxis {...Y_AXIS} allowDecimals={false} />
          <Tooltip content={QuizTooltip} cursor={{ fill: 'var(--muted)' }} />
          <Bar dataKey="voters" fill="var(--chart-quiz)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </Chart>
    </Card>
  )
}
