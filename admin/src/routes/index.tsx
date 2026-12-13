import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { formatDateTime } from '@/format'
import { type Orpc } from '@/orpc'

export const Route = createFileRoute('/')({
  loader: ({ context: { orpc, queryClient } }) => Promise.all([queryClient.ensureQueryData(orpc.overview.queryOptions()), queryClient.ensureQueryData(orpc.quizRequests.queryOptions())]),
  component: Overview
})

type OverviewData = Awaited<ReturnType<Orpc['overview']['call']>>
type Check = OverviewData['checks']['attendanceReminder']

const STATE_LABELS = { regular: 'As scheduled', moved: 'Moved', cancelled: 'Cancelled' }
const DEPENDENCY_NAMES: Record<string, string> = { telegram: 'Telegram', database: 'Database', reactions: 'Reactions (bot admin of the team chat)', mtproto: 'MTProto', ollama: 'LLM' }
const HEALTH_LABELS = { ok: 'ok', down: 'down', disabled: 'off' }

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-border p-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="flex flex-col gap-1 text-sm">{children}</div>
    </section>
  )
}

const checkText = (check: Check): string => {
  if (!check) return 'armed once the announcement is posted'
  switch (check.state) {
    case 'armed': return `armed for ${formatDateTime(check.at)}`
    case 'fired': return `ran ${formatDateTime(check.at)}`
    case 'skipped': return `skipped: ${check.reason}`
  }
}

function Announcement({ announcement }: { announcement: OverviewData['announcement'] }) {
  switch (announcement.state) {
    case 'posted': return announcement.link ? <a className="underline" href={announcement.link}>Posted</a> : <p>Posted</p>
    case 'due': return <p>{`Due ${formatDateTime(announcement.at)}`}</p>
    case 'missing': return <p>Not found in the team chat</p>
    case 'unreadable': return <p>Can't tell: the team chat can't be read</p>
  }
}

function Overview() {
  const { orpc } = Route.useRouteContext()
  const { data: { training, announcement, count, checks, quiz, bot } } = useSuspenseQuery(orpc.overview.queryOptions())
  const { data: requests } = useSuspenseQuery(orpc.quizRequests.queryOptions())
  const waiting = requests.filter(({ status }) => status === 'pending').length
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Next training">
        <p className="text-base font-medium">{formatDateTime(training.startsAt)}</p>
        <p>{training.location.url ? <a className="underline" href={training.location.url}>{training.location.name}</a> : training.location.name}</p>
        <p>{`${training.season === 'winter' ? 'Winter' : 'Summer'} season · ${STATE_LABELS[training.state]}`}</p>
      </Card>
      <Card title="Announcement">
        <Announcement announcement={announcement} />
        <p>{count ? `Players in: ${count.count} / ${count.threshold}` : 'Players in: nothing to count yet'}</p>
        <p>{`Attendance reminder: ${checkText(checks.attendanceReminder)}`}</p>
        <p>{`Cancellation notice: ${checkText(checks.cancellationNotice)}`}</p>
      </Card>
      <Card title="Rules quiz">
        <p>{quiz.enabled ? `On, ${quiz.mode} questions` : 'Off'}</p>
        {quiz.enabled && <p>{quiz.answerDue ? `Answer to ${quiz.answerDue.questionId} due ${formatDateTime(quiz.answerDue.at)}` : 'No answer pending'}</p>}
      </Card>
      <Card title="Quiz change requests">
        <Link to="/requests" className="underline">{waiting === 0 ? 'None waiting' : `${waiting} waiting for a review`}</Link>
      </Card>
      {bot && (
        <Card title="Health">
          <ul>
            {Object.entries(bot.health).map(([name, { status, error }]) => (
              <li key={name} title={error} className={status === 'down' ? 'text-red-700' : undefined}>
                {`${DEPENDENCY_NAMES[name] ?? name}: ${HEALTH_LABELS[status]}`}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted-foreground">{`dot ${bot.version}, up since ${formatDateTime(bot.startedAt)}`}</p>
        </Card>
      )}
    </div>
  )
}
