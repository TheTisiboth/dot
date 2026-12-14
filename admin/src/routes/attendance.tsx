import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Bar, CartesianGrid, Cell, ComposedChart, Curve, type CurveProps, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, usePlotArea } from 'recharts'
import { buttonVariants } from '@/components/ui/button'
import { WEEKDAYS, formatDay } from '@/format'
import { type ApiOutputs } from '@/orpc'

export const Route = createFileRoute('/attendance')({
  validateSearch: (search: Record<string, unknown>): { year?: number } => ({ year: Number.isInteger(search.year) ? search.year as number : undefined }),
  loaderDeps: ({ search: { year } }) => ({ year: year ?? new Date().getFullYear() }),
  loader: ({ context: { orpc, queryClient }, deps: { year } }) => queryClient.ensureQueryData(orpc.attendance.queryOptions({ input: { year } })),
  component: Attendance
})

type Outcome = ApiOutputs['attendance']['records'][number]['outcome']

const OUTCOME_COLORS: Record<Outcome, string> = { held: 'var(--chart-held)', lowAttendance: 'var(--chart-low)', cancelled: 'var(--muted-foreground)' }
const OUTCOME_LABELS: Record<Outcome, string> = { held: 'Enough players', lowAttendance: 'Too few players', cancelled: 'Cancelled' }

/** From edge to edge: by default a line stops at the middle of the first and last bars. */
function NeededLine({ points = [], ...curve }: CurveProps) {
  const plot = usePlotArea()
  if (!plot) return null
  return <Curve {...curve} points={[{ x: plot.x, y: points.at(0)?.y ?? null }, ...points, { x: plot.x + plot.width, y: points.at(-1)?.y ?? null }]} />
}

function Attendance() {
  const { orpc } = Route.useRouteContext()
  const { year } = Route.useLoaderDeps()
  const { data: { years, records, summary } } = useSuspenseQuery(orpc.attendance.queryOptions({ input: { year } }))
  const tabs = [...new Set([...years, new Date().getFullYear()])].sort((a, b) => a - b)
  const points = records.map(record => ({ ...record, day: formatDay(record.trainingAt) }))
  return (
    <div className="flex flex-col gap-4">
      <nav className="flex gap-1">
        {tabs.map(tab => <Link key={tab} to="/attendance" search={{ year: tab }} className={buttonVariants({ variant: tab === year ? 'default' : 'ghost', size: 'sm' })}>{String(tab)}</Link>)}
      </nav>
      {records.length === 0
        ? <p className="text-sm text-muted-foreground">{`No training recorded in ${year}.`}</p>
        : (
            <>
              <ul className="flex flex-wrap gap-6 text-sm">
                {(Object.keys(OUTCOME_LABELS) as Outcome[]).map(outcome => (
                  <li key={outcome} className="flex items-center gap-1">
                    <span className="inline-block size-3 rounded-sm" style={{ background: OUTCOME_COLORS[outcome] }} />
                    {`${OUTCOME_LABELS[outcome]}: ${summary[outcome]}`}
                  </li>
                ))}
                <li>- - - Players needed</li>
              </ul>
              <div className="h-80 rounded-md border border-border bg-card pt-4 pr-4" role="img" aria-label={`Players per training in ${year}, against the players needed`}>
                <ResponsiveContainer>
                  <ComposedChart data={points}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value, name, { payload }) => name === 'needed' ? [value, 'Players needed'] : [value, `Players in (${OUTCOME_LABELS[(payload as { outcome: Outcome }).outcome].toLowerCase()})`]} />
                    <Bar dataKey="thumbsUp" radius={4}>
                      {points.map(({ trainingAt, outcome }) => <Cell key={trainingAt.getTime()} fill={OUTCOME_COLORS[outcome]} />)}
                    </Bar>
                    <Line dataKey="needed" type="step" shape={<NeededLine />} isAnimationActive={false} dot={false} stroke="var(--foreground)" strokeDasharray="4 4" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              {summary.average !== null && (
                <ul className="flex flex-col gap-1 text-sm">
                  <li className="font-medium">{`${summary.average.toFixed(1)} players on average`}</li>
                  {summary.byWeekday.map(({ weekday, trainings, average }) => <li key={weekday}>{`${WEEKDAYS[weekday]}: ${average.toFixed(1)} players on average (${trainings} ${trainings === 1 ? 'training' : 'trainings'})`}</li>)}
                </ul>
              )}
              <p className="text-sm text-muted-foreground">Players are the 👍 on each announcement. Averages leave out cancelled trainings.</p>
            </>
          )}
    </div>
  )
}
