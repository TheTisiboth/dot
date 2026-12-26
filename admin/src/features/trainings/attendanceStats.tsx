import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate} from '@tanstack/react-router'
import { Bar, CartesianGrid, Cell, ComposedChart, Curve, type CurveProps, Line, Tooltip, type TooltipContentProps, XAxis, YAxis, usePlotArea } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chart, ChartTooltip, GRID, Legend, LegendItem, X_AXIS, Y_AXIS } from '@/components/ui/chart'
import { PillGroup } from '@/components/ui/pillGroup'
import { Speech } from '@/components/ui/speech'
import { Tabs, tab } from '@/components/ui/tabs'
import { WEEKDAYS, formatDay, formatPercent } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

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

const trainingsText = (count: number): string => `${count} ${count === 1 ? 'training' : 'trainings'}`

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

function TeamSummary({ average, byWeekday }: Attendance['summary']) {
  if (average === null) return null
  return (
    <ul className="flex flex-col gap-1">
      <li className="text-lg font-bold">{`${average.toFixed(1)} players on average`}</li>
      {byWeekday.map(({ weekday, trainings, average }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${average.toFixed(1)} players on average (${trainingsText(trainings)})`}</li>)}
    </ul>
  )
}

function MySummary({ trainings, joined, byWeekday }: NonNullable<Attendance['mine']>) {
  if (trainings === 0) return <p className="font-medium">The bot has none of your 👍 for these trainings.</p>
  return (
    <ul className="flex flex-col gap-1">
      <li className="text-lg font-bold">{`You were in for ${joined} of ${trainingsText(trainings)} (${formatPercent(joined / trainings)})`}</li>
      {byWeekday.map(({ weekday, trainings, joined }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${joined} of ${trainings}`}</li>)}
    </ul>
  )
}

/** The bars of each look, for the legend: mine when `mine`, else the team's. */
const countsOf = ({ records, summary }: Attendance, mine: Attendance['mine']): Array<[Look, number]> => mine
  ? [['joined', mine.joined], ['missed', mine.trainings - mine.joined], ['unknown', records.length - summary.cancelled - mine.trainings], ['cancelled', summary.cancelled]]
  : [['held', summary.held], ['lowAttendance', summary.lowAttendance], ['cancelled', summary.cancelled]]

/** The years with a record, and this one even before it has any. */
function YearTabs({ years, year, who }: { years: number[]; year: number; who: 'me' | undefined }) {
  const shown = [...new Set([...years, new Date().getFullYear()])].sort((a, b) => a - b)
  return (
    <Tabs label="Year">
      {shown.map(other => <Link key={other} to="/stats" search={{ year: other, who }} {...tab(other === year)}>{String(other)}</Link>)}
    </Tabs>
  )
}

function WhoseAttendance({ year, mine }: { year: number; mine: boolean }) {
  const navigate = useNavigate()
  return (
    <PillGroup role="group" aria-label="Whose attendance" boxed>
      <Button size="sm" variant="choice" aria-pressed={!mine} onClick={() => navigate({ to: '/stats', search: { year } })}>Everyone</Button>
      <Button size="sm" variant="choice" aria-pressed={mine} onClick={() => navigate({ to: '/stats', search: { year, who: 'me' } })}>Just me</Button>
    </PillGroup>
  )
}

export function AttendanceStats({ year, who }: { year: number; who: 'me' | undefined }) {
  const orpc = useOrpc()
  const { data: attendance } = useSuspenseQuery(orpc.attendance.queryOptions({ input: { year } }))
  const { years, records, summary } = attendance
  // A guest has none, even from a link to it
  const mine = who === 'me' ? attendance.mine : null
  const points = records.map((record): Point => ({ ...record, day: formatDay(record.trainingAt), look: mine ? myLook(record) : record.outcome }))
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <YearTabs years={years} year={year} who={who} />
        {attendance.mine && <WhoseAttendance year={year} mine={!!mine} />}
      </div>
      {records.length === 0
        ? <Speech><p>{`No training recorded in ${year}.`}</p></Speech>
        : (
            <Card aria-label="Attendance" className="flex flex-col gap-4">
              <Looks counts={countsOf(attendance, mine)} />
              <Chart label={`Players per training in ${year}, ${mine ? 'and whether you were in' : 'against the players needed'}`}>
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
              {mine ? <MySummary {...mine} /> : <TeamSummary {...summary} />}
              <p className="text-muted-foreground">
                {mine
                  ? 'You were in when you gave 👍 on the announcement. Cancelled trainings do not count. Only you see this.'
                  : 'Players are the 👍 on each announcement. Averages leave out cancelled trainings.'}
              </p>
            </Card>
          )}
    </div>
  )
}
