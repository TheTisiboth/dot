import { Link, createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { z } from 'zod'
import { AttendanceStats } from '@/features/trainings/attendanceStats'
import { QuizStats } from '@/features/quiz/quizStats'
import { Page } from '@/components/ui/layout/page'
import { Tabs, tab } from '@/components/ui/layout/tabs'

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
  const { tab: shown, year } = Route.useLoaderDeps()
  const { who } = Route.useSearch()
  return (
    <Page title="Stats">
      <Tabs label="Stats">
        {TABS.map(name => <Link key={name} to="/stats" search={{ tab: name }} {...tab(name === shown)}>{TAB_LABELS[name]}</Link>)}
      </Tabs>
      {shown === 'quiz' ? <QuizStats /> : <AttendanceStats year={year} who={who} />}
    </Page>
  )
}
