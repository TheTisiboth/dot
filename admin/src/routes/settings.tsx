import { Link, createFileRoute } from '@tanstack/react-router'
import { useCan } from '@/auth'
import { BotSettings } from '@/components/settings/botSettings'
import { TRAINING_TABS, TrainingSettings } from '@/components/settings/trainingSettings'
import { buttonVariants } from '@/components/ui/button'

const TABS = [...TRAINING_TABS, 'bot'] as const
type Tab = typeof TABS[number]

const TAB_LABELS: Record<Tab, string> = { attendance: 'Reminders', winter: 'Winter season', summer: 'Summer season', bot: 'Messages and quiz' }

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => ({ tab: TABS.find(tab => tab === search.tab) }),
  loaderDeps: ({ search: { tab } }) => ({ bot: tab === 'bot' }),
  loader: async ({ context: { orpc, queryClient }, deps: { bot } }) => {
    await (bot ? queryClient.ensureQueryData(orpc.botSettings.queryOptions()) : queryClient.ensureQueryData(orpc.trainingSettings.queryOptions()))
  },
  component: Settings
})

function Settings() {
  const { tab = 'attendance' } = Route.useSearch()
  const can = useCan()
  return (
    <div className="flex flex-col gap-4">
      <nav className="flex flex-wrap gap-1">
        {(can('editBotSettings') ? TABS : TRAINING_TABS).map(name => <Link key={name} to="/settings" search={{ tab: name }} className={buttonVariants({ variant: name === tab ? 'default' : 'ghost', size: 'sm' })}>{TAB_LABELS[name]}</Link>)}
      </nav>
      {tab === 'bot' ? <BotSettings /> : <TrainingSettings tab={tab} />}
    </div>
  )
}
