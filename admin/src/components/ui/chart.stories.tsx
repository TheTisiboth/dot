import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from './card'
import { Chart, ChartTooltip, GRID, Legend, LegendItem, X_AXIS, Y_AXIS } from './chart'

const meta: Meta<typeof Chart> = { title: 'Design system/Chart', component: Chart }
export default meta

export const Default: StoryObj<typeof Chart> = {
  render: () => (
    <Card className="flex max-w-lg flex-col gap-4 text-sm">
      <Legend><LegendItem mark={<circle cx="6" cy="6" r="5" fill="var(--chart-quiz)" />}>Voters</LegendItem></Legend>
      <Chart label="Voters per quiz">
        <BarChart data={[{ day: '7 Oct', voters: 9 }, { day: '14 Oct', voters: 12 }]}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...X_AXIS} />
          <YAxis {...Y_AXIS} />
          <Tooltip content={() => <ChartTooltip title="One day"><p>Its voters</p></ChartTooltip>} />
          <Bar dataKey="voters" fill="var(--chart-quiz)" />
        </BarChart>
      </Chart>
    </Card>
  )
}
