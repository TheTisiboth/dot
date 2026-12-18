import { Link, createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { z } from 'zod'
import { AttendanceStats } from '@/components/stats/attendanceStats'
import { QuizStats } from '@/components/stats/quizStats'
import { buttonVariants } from '@/components/ui/button'

const TABS = ['attendance', 'quiz'] as const
type Tab = typeof TABS[number]

const DEFAULT_TAB = 'attendance'

const TAB_LABELS: Record<Tab, string> = { attendance: 'Attendance', quiz: 'Quiz' }

export const Route = createFileRoute('/stats')({
  validateSearch: z.object({
    tab: z.enum(TABS).default(DEFAULT_TAB).catch(DEFAULT_TAB),
    year: z.int().optional().catch(undefined),
    who: z.literal('me').optional().catch(undefined)
  }),
  search: { middlewares: [stripSearchParams({ tab: DEFAULT_TAB })] },
  loaderDeps: ({ search: { tab, year = new Date().getFullYear() } }) => ({ tab, year }),
  loader: ({ context: { orpc, queryClient }, deps: { tab, year } }) =>
    tab === 'quiz' ? queryClient.ensureQueryData(orpc.quizProgress.queryOptions()) : queryClient.ensureQueryData(orpc.attendance.queryOptions({ input: { year } })),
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
