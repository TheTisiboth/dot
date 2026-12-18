import { Link, createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { z } from 'zod'
import { useCan } from '@/auth'
import { BotSettings } from '@/components/settings/botSettings'
import { TRAINING_TABS, TRAINING_TAB_LABELS, TrainingSettings } from '@/components/settings/trainingSettings'
import { buttonVariants } from '@/components/ui/button'

const TABS = [...TRAINING_TABS, 'bot'] as const
type Tab = typeof TABS[number]

const DEFAULT_TAB = 'attendance'

const TAB_LABELS: Record<Tab, string> = { ...TRAINING_TAB_LABELS, bot: 'Messages and quiz' }

export const Route = createFileRoute('/settings')({
  validateSearch: z.object({ tab: z.enum(TABS).default(DEFAULT_TAB).catch(DEFAULT_TAB) }),
  search: { middlewares: [stripSearchParams({ tab: DEFAULT_TAB })] },
  loaderDeps: ({ search: { tab } }) => ({ bot: tab === 'bot' }),
  loader: ({ context: { orpc, queryClient }, deps: { bot } }) =>
    bot ? queryClient.ensureQueryData(orpc.botSettings.queryOptions()) : queryClient.ensureQueryData(orpc.trainingSettings.queryOptions()),
  component: Settings
})

function Settings() {
  const { tab } = Route.useSearch()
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
