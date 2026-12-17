import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate, useRouteContext } from '@tanstack/react-router'
import { Bar, CartesianGrid, Cell, ComposedChart, Curve, type CurveProps, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, usePlotArea } from 'recharts'
import { Button, buttonVariants } from '@/components/ui/button'
import { PillGroup } from '@/components/ui/pillGroup'
import { WEEKDAYS, formatDay, formatPercent } from '@/format'
import { type ApiOutputs } from '@/orpc'

type Attendance = ApiOutputs['attendance']
type Training = Attendance['records'][number]

type Look = Training['outcome'] | 'joined' | 'missed' | 'unknown'

/** How a bar looks: by outcome for everyone, by whether you were in for yourself. */
const LOOKS: Record<Look, { label: string; colors: { fill: string; stroke?: string; strokeDasharray?: string } }> = {
  held: { label: 'Enough players', colors: { fill: 'var(--chart-held)' } },
  lowAttendance: { label: 'Too few players', colors: { fill: 'var(--chart-low)' } },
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

function Legend({ counts }: { counts: Array<[Look, number]> }) {
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
      {counts.filter(([look, count]) => look !== 'unknown' || count > 0).map(([look, count]) => (
        <li key={look} className="flex items-center gap-1">
          <svg aria-hidden className="size-3"><rect x="0.5" y="0.5" width="11" height="11" rx="2" {...LOOKS[look].colors} /></svg>
          {`${LOOKS[look].label}: ${count}`}
        </li>
      ))}
      <li>- - - Players needed</li>
    </ul>
  )
}

function TeamSummary({ average, byWeekday }: Attendance['summary']) {
  if (average === null) return null
  return (
    <ul className="flex flex-col gap-1 text-sm">
      <li className="font-medium">{`${average.toFixed(1)} players on average`}</li>
      {byWeekday.map(({ weekday, trainings, average }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${average.toFixed(1)} players on average (${trainingsText(trainings)})`}</li>)}
    </ul>
  )
}

function MySummary({ trainings, joined, byWeekday }: NonNullable<Attendance['mine']>) {
  if (trainings === 0) return <p className="text-sm font-medium">The bot has none of your 👍 for these trainings.</p>
  return (
    <ul className="flex flex-col gap-1 text-sm">
      <li className="font-medium">{`You were in for ${joined} of ${trainingsText(trainings)} (${formatPercent(joined / trainings)})`}</li>
      {byWeekday.map(({ weekday, trainings, joined }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${joined} of ${trainings}`}</li>)}
    </ul>
  )
}

export function AttendanceStats({ year, who }: { year: number; who: 'me' | undefined }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const navigate = useNavigate()
  const { data: { years, records, summary, mine: myAttendance } } = useSuspenseQuery(orpc.attendance.queryOptions({ input: { year } }))
  // A guest has none, even from a link to it
  const mine = who === 'me' ? myAttendance : null
  const tabs = [...new Set([...years, new Date().getFullYear()])].sort((a, b) => a - b)
  const points = records.map(record => ({ ...record, day: formatDay(record.trainingAt), look: mine ? myLook(record) : record.outcome }))
  const counts: Array<[Look, number]> = mine
    ? [['joined', mine.joined], ['missed', mine.trainings - mine.joined], ['unknown', records.length - summary.cancelled - mine.trainings], ['cancelled', summary.cancelled]]
    : [['held', summary.held], ['lowAttendance', summary.lowAttendance], ['cancelled', summary.cancelled]]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Year" className="flex gap-1">
          {tabs.map(tab => <Link key={tab} to="/stats" search={{ year: tab, who }} className={buttonVariants({ variant: tab === year ? 'default' : 'ghost', size: 'sm' })}>{String(tab)}</Link>)}
        </nav>
        {myAttendance && (
          <PillGroup role="group" aria-label="Whose attendance" className="rounded-full bg-muted p-1">
            <Button size="sm" variant="choice" aria-pressed={!mine} onClick={() => navigate({ to: '/stats', search: { year } })}>Everyone</Button>
            <Button size="sm" variant="choice" aria-pressed={!!mine} onClick={() => navigate({ to: '/stats', search: { year, who: 'me' } })}>Just me</Button>
          </PillGroup>
        )}
      </div>
      {records.length === 0
        ? <p className="text-sm text-muted-foreground">{`No training recorded in ${year}.`}</p>
        : (
            <>
              <Legend counts={counts} />
              <div className="h-80 rounded-md border border-border bg-card pt-4 pr-4" role="img" aria-label={`Players per training in ${year}, ${mine ? 'and whether you were in' : 'against the players needed'}`}>
                <ResponsiveContainer>
                  <ComposedChart data={points}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value, name, { payload }) => [value, name === 'needed' ? 'Players needed' : playersInText((payload as { look: Look }).look)]} />
                    <Bar dataKey="thumbsUp" radius={4}>
                      {points.map(({ trainingAt, look }) => <Cell key={trainingAt.getTime()} {...LOOKS[look].colors} />)}
                    </Bar>
                    <Line dataKey="needed" type="step" shape={<NeededLine />} isAnimationActive={false} dot={false} stroke="var(--foreground)" strokeDasharray="4 4" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              {mine ? <MySummary {...mine} /> : <TeamSummary {...summary} />}
              <p className="text-sm text-muted-foreground">
                {mine
                  ? 'You were in when you gave 👍 on the announcement. Cancelled trainings do not count. Only you see this.'
                  : 'Players are the 👍 on each announcement. Averages leave out cancelled trainings.'}
              </p>
            </>
          )}
    </div>
  )
}
