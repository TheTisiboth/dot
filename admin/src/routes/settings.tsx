import { createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { z } from 'zod'
import { useCan } from '@/auth'
import { BotSettings } from '@/components/settings/botSettings'
import { SECTIONS } from '@/components/settings/settingsSection'
import { SEASONS, TrainerSettings } from '@/components/settings/trainerSettings'

const DEFAULT_SEASON = 'winter'

export const Route = createFileRoute('/settings')({
  validateSearch: z.object({
    /** The section open on the page. */
    section: z.enum(SECTIONS).optional().catch(undefined),
    season: z.enum(SEASONS).default(DEFAULT_SEASON).catch(DEFAULT_SEASON)
  }),
  search: { middlewares: [stripSearchParams({ season: DEFAULT_SEASON })] },
  loader: async ({ context: { orpc, queryClient } }) => {
    const { permissions } = await queryClient.ensureQueryData(orpc.me.queryOptions())
    await Promise.all([
      queryClient.ensureQueryData(orpc.trainerSettings.queryOptions()),
      permissions.includes('editBotSettings') && queryClient.ensureQueryData(orpc.botSettings.queryOptions())
    ])
  },
  component: Settings
})

function Settings() {
  const { section, season } = Route.useSearch()
  const can = useCan()
  return (
    <div className="flex flex-col gap-8">
      <TrainerSettings opened={section} season={season} />
      {can('editBotSettings') && <BotSettings opened={section} />}
    </div>
  )
}
