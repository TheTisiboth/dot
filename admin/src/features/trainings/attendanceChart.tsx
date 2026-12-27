import { Bar, CartesianGrid, Cell, ComposedChart, Curve, type CurveProps, Line, Tooltip, type TooltipContentProps, XAxis, YAxis, usePlotArea } from 'recharts'
import { Chart, ChartTooltip, GRID, Legend, LegendItem, X_AXIS, Y_AXIS } from '@/components/ui/display/chart'
import { formatDay } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'

type Attendance = ApiOutputs['attendance']
type Training = Attendance['records'][number]

type Look = Training['outcome'] | 'joined' | 'missed' | 'unknown'
type Point = Training & { day: string; look: Look }

/** How a bar looks: by outcome for everyone, by whether you were in for yourself. */
const LOOKS: Record<Look, { label: string; colors: { fill: string; stroke?: string; strokeDasharray?: string } }> = {
  held: { label: 'Enough players', colors: { fill: 'var(--chart-held)' } },
  lowAttendance: { label: 'Too few players', colors: { fill: 'var(--chart-low)', stroke: 'var(--control)' } },
  cancelled: { label: 'Cancelled', colors: { fill: 'var(--muted-foreground)' } },
  joined: { label: 'You were in', colors: { fill: 'var(--chart-held)' } },
  missed: { label: 'You were not in', colors: { fill: 'var(--muted)', stroke: 'var(--chart-absent)' } },
  unknown: { label: 'No data', colors: { fill: 'none', stroke: 'var(--chart-absent)', strokeDasharray: '3 3' } }
}

const myLook = ({ outcome, joined }: Training): Look => {
  if (outcome === 'cancelled') return outcome
  if (joined === null) return 'unknown'
  return joined ? 'joined' : 'missed'
}

// The players are known even when whether you were one is not
const playersInText = (look: Look): string => look === 'unknown' ? 'Players in' : `Players in (${LOOKS[look].label.toLowerCase()})`

/** The bars of each look, for the legend: mine when `mine`, else the team's. */
const countsOf = ({ records, summary }: Attendance, mine: Attendance['mine']): Array<[Look, number]> => mine
  ? [['joined', mine.joined], ['missed', mine.trainings - mine.joined], ['unknown', records.length - summary.cancelled - mine.trainings], ['cancelled', summary.cancelled]]
  : [['held', summary.held], ['lowAttendance', summary.lowAttendance], ['cancelled', summary.cancelled]]

/** From edge to edge: by default a line stops at the middle of the first and last bars. */
function NeededLine({ points = [], ...curve }: CurveProps) {
  const plot = usePlotArea()
  if (!plot) return null
  return <Curve {...curve} points={[{ x: plot.x, y: points.at(0)?.y ?? null }, ...points, { x: plot.x + plot.width, y: points.at(-1)?.y ?? null }]} />
}

function Looks({ counts }: { counts: Array<[Look, number]> }) {
  return (
    <Legend>
      {counts.filter(([look, count]) => look !== 'unknown' || count > 0).map(([look, count]) => (
        <LegendItem key={look} mark={<rect x="0.5" y="0.5" width="11" height="11" rx="2" {...LOOKS[look].colors} />}>{`${LOOKS[look].label}: ${count}`}</LegendItem>
      ))}
      <LegendItem mark={<path d="M0 6h12" stroke="var(--foreground)" strokeDasharray="3 1.5" />}>Players needed</LegendItem>
    </Legend>
  )
}

function TrainingTooltip({ active, payload }: TooltipContentProps) {
  // The library boundary: the chart's rows are the points
  const point = payload[0]?.payload as Point | undefined
  if (!active || !point) return null
  return (
    <ChartTooltip title={point.day}>
      <p className="font-medium">{`${playersInText(point.look)}: ${point.thumbsUp}`}</p>
      <p>{`Players needed: ${point.needed}`}</p>
    </ChartTooltip>
  )
}

/** The players in per training, against those needed; `mine`: and whether I was in. */
export function AttendanceChart({ attendance, mine, label }: { attendance: Attendance; mine: Attendance['mine']; label: string }) {
  const points = attendance.records.map((record): Point => ({ ...record, day: formatDay(record.trainingAt), look: mine ? myLook(record) : record.outcome }))
  return (
    <>
      <Looks counts={countsOf(attendance, mine)} />
      <Chart label={label}>
        <ComposedChart data={points}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="day" {...X_AXIS} />
          <YAxis {...Y_AXIS} allowDecimals={false} />
          <Tooltip content={TrainingTooltip} />
          <Bar dataKey="thumbsUp" radius={4}>
            {points.map(({ trainingAt, look }) => <Cell key={trainingAt.getTime()} {...LOOKS[look].colors} />)}
          </Bar>
          <Line dataKey="needed" type="step" shape={<NeededLine />} isAnimationActive={false} dot={false} stroke="var(--foreground)" strokeDasharray="4 4" />
        </ComposedChart>
      </Chart>
    </>
  )
}
