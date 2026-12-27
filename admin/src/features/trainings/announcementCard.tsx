import { useSuspenseQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { Card, CardTitle } from '@/components/ui/layout/card'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

type OverviewData = ApiOutputs['overview']
type Check = OverviewData['checks']['attendanceReminder']

const POSTED = 'Posted in the team chat'

const checkText = (check: Check, condition: string): string => {
  if (!check) return 'planned once the announcement is posted'
  switch (check.state) {
    case 'armed': return `${formatDateTime(check.at)}, ${condition}`
    // Not "sent": with enough players, nothing is
    case 'fired': return `checked ${formatDateTime(check.at)}, goes out only ${condition}`
    case 'skipped': return `not sent, ${check.reason}`
  }
}

function Announcement({ announcement }: { announcement: OverviewData['announcement'] }) {
  switch (announcement.state) {
    case 'posted': return announcement.link ? <a className="link" href={announcement.link}>{POSTED}</a> : <p>{POSTED}</p>
    case 'due': return <p>{`Goes out in the team chat ${formatDateTime(announcement.at)}`}</p>
    case 'off': return <p>Off: the bot does not announce trainings</p>
    case 'missing': return <p>Not found in the team chat</p>
    case 'unreadable': return <p>The bot can't check the team chat right now</p>
  }
}

/** On the overview: what the bot told the team of the next training, and what it will. */
export function AnnouncementCard() {
  const orpc = useOrpc()
  const { data: { announcement, checks } } = useSuspenseQuery(orpc.overview.queryOptions({ select: ({ announcement, checks }) => ({ announcement, checks }) }))
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={Megaphone}>Announcement</CardTitle>
      <Announcement announcement={announcement} />
      <p>{`Reminder to the team: ${checkText(checks.attendanceReminder, 'if players are missing')}`}</p>
      <p>{`Alert to the trainers: ${checkText(checks.cancellationNotice, 'if players are still missing')}`}</p>
    </Card>
  )
}
