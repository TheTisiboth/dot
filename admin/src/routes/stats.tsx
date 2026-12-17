import { Link, createFileRoute } from '@tanstack/react-router'
import { AttendanceStats } from '@/components/stats/attendanceStats'
import { QuizStats } from '@/components/stats/quizStats'
import { buttonVariants } from '@/components/ui/button'

const TABS = ['attendance', 'quiz'] as const
type Tab = typeof TABS[number]

const TAB_LABELS: Record<Tab, string> = { attendance: 'Attendance', quiz: 'Quiz' }

export const Route = createFileRoute('/stats')({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab; year?: number; who?: 'me' } => ({
    tab: TABS.find(tab => tab === search.tab),
    year: Number.isInteger(search.year) ? search.year as number : undefined,
    who: search.who === 'me' ? 'me' : undefined
  }),
  loaderDeps: ({ search: { tab = 'attendance', year = new Date().getFullYear() } }) => ({ tab, year }),
  loader: async ({ context: { orpc, queryClient }, deps: { tab, year } }) => {
    await (tab === 'quiz' ? queryClient.ensureQueryData(orpc.quizProgress.queryOptions()) : queryClient.ensureQueryData(orpc.attendance.queryOptions({ input: { year } })))
  },
  component: Stats
})

function Stats() {
  const { tab, year } = Route.useLoaderDeps()
  const { who } = Route.useSearch()
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Stats" className="flex gap-1">
        {TABS.map(name => <Link key={name} to="/stats" search={{ tab: name }} className={buttonVariants({ variant: name === tab ? 'default' : 'ghost', size: 'sm' })}>{TAB_LABELS[name]}</Link>)}
      </nav>
      {tab === 'quiz' ? <QuizStats /> : <AttendanceStats year={year} who={who} />}
    </div>
  )
}
