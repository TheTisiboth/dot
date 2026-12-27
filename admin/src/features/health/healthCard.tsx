import { useSuspenseQuery } from '@tanstack/react-query'
import { HeartPulse } from 'lucide-react'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { Pill } from '@/components/ui/display/pill'
import { formatDateTime } from '@/lib/format'
import { useOrpc } from '@/lib/orpc'

const DEPENDENCY_NAMES: Record<string, string> = { telegram: 'Telegram', database: 'Database', reactions: 'Team chat 👍 (the bot must be admin there)', ollama: 'AI-written messages (Ollama)' }
const HEALTH_LABELS = { ok: 'working', down: 'not working', disabled: 'off' }
const HEALTH_TONES = { ok: 'success', down: 'danger', disabled: 'neutral' } as const

/** Only for whoever may see how the bot runs. */
export function HealthCard() {
  const orpc = useOrpc()
  const { data: bot } = useSuspenseQuery(orpc.overview.queryOptions({ select: ({ bot }) => bot }))
  return bot && (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={HeartPulse}>Bot health</CardTitle>
      <ul>
        {Object.entries(bot.health).map(([name, { status, error }]) => (
          <li key={name} className="flex flex-wrap items-center justify-between gap-x-2 py-0.5">
            <span className="flex-1">{DEPENDENCY_NAMES[name] ?? name}</span>
            <Pill tone={HEALTH_TONES[status]}>{HEALTH_LABELS[status]}</Pill>
            {error && <span className="w-full text-xs text-muted-foreground wrap-anywhere">{error}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-muted-foreground">{`Version ${bot.version}, running since ${formatDateTime(bot.startedAt)}`}</p>
    </Card>
  )
}
