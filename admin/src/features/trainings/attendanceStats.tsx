import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/actions/button'
import { Card } from '@/components/ui/layout/card'
import { PillGroup } from '@/components/ui/layout/pillGroup'
import { Speech } from '@/components/ui/feedback/speech'
import { Tabs, tab } from '@/components/ui/layout/tabs'
import { useOrpc } from '@/lib/orpc'
import { AttendanceChart } from './attendanceChart'
import { MySummary, TeamSummary } from './attendanceSummaries'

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

/** The attendance of a year: the team's, or with `who` my own. */
export function AttendanceStats({ year, who }: { year: number; who: 'me' | undefined }) {
  const { data: attendance } = useSuspenseQuery(useOrpc().attendance.queryOptions({ input: { year } }))
  // A guest has none, even from a link to it
  const mine = who === 'me' ? attendance.mine : null
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <YearTabs years={attendance.years} year={year} who={who} />
        {attendance.mine && <WhoseAttendance year={year} mine={!!mine} />}
      </div>
      {attendance.records.length === 0
        ? <Speech><p>{`No training recorded in ${year}.`}</p></Speech>
        : (
            <Card aria-label="Attendance" className="flex flex-col gap-4">
              <AttendanceChart attendance={attendance} mine={mine} label={`Players per training in ${year}, ${mine ? 'and whether you were in' : 'against the players needed'}`} />
              {mine ? <MySummary {...mine} /> : <TeamSummary {...attendance.summary} />}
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
