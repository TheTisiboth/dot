import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { PlayersIn } from '@/components/playersIn'
import { matchesFilters } from '@/components/quizFilters'
import { TRAINING_STATE_LABELS, formatDateTime } from '@/format'
import { type ApiOutputs } from '@/orpc'

export const Route = createFileRoute('/')({
  loader: ({ context: { orpc, queryClient } }) => Promise.all([
    queryClient.ensureQueryData(orpc.overview.queryOptions()),
    queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
    queryClient.ensureQueryData(orpc.quizQuestions.queryOptions())
  ]),
  component: Overview
})

type OverviewData = ApiOutputs['overview']
type Check = OverviewData['checks']['attendanceReminder']

const DEPENDENCY_NAMES: Record<string, string> = { telegram: 'Telegram', database: 'Database', reactions: 'Team chat 👍 (the bot must be admin there)', mtproto: 'Team chat history (MTProto)', ollama: 'AI-written messages (Ollama)' }
// What the link opens, so its count is the list's
const FLAGGED = { flagged: true }
const POSTED = 'Posted in the team chat'
const HEALTH_LABELS = { ok: 'working', down: 'not working', disabled: 'off' }

const counted = (count: number, noun: string): string => `${count === 0 ? 'No' : count} ${noun}${count === 1 ? '' : 's'}`

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-border p-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="flex flex-col gap-1 text-sm">{children}</div>
    </section>
  )
}

const checkText = (check: Check, condition: string): string => {
  if (!check) return 'planned once the announcement is posted'
  switch (check.state) {
    case 'armed': return `${formatDateTime(check.at)}, ${condition}`
    // Not "sent": with enough players, nothing is
    case 'fired': return `players counted ${formatDateTime(check.at)}`
    case 'skipped': return `not sent, ${check.reason}`
  }
}

function Announcement({ announcement }: { announcement: OverviewData['announcement'] }) {
  switch (announcement.state) {
    case 'posted': return announcement.link ? <a className="underline" href={announcement.link}>{POSTED}</a> : <p>{POSTED}</p>
    case 'due': return <p>{`Goes out ${formatDateTime(announcement.at)}`}</p>
    case 'missing': return <p>Not found in the team chat</p>
    case 'unreadable': return <p>Can't tell: the team chat can't be read</p>
  }
}

function Overview() {
  const { orpc } = Route.useRouteContext()
  const { data: { training, announcement, count, checks, quiz, bot } } = useSuspenseQuery(orpc.overview.queryOptions())
  const { data: requests } = useSuspenseQuery(orpc.quizRequests.queryOptions())
  const { data: { questions, flagging } } = useSuspenseQuery(orpc.quizQuestions.queryOptions())
  const waiting = requests.filter(({ status }) => status === 'pending').length
  const flagged = questions.filter(matchesFilters(FLAGGED)).length
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Next training">
        <p className="text-base font-medium">{formatDateTime(training.startsAt)}</p>
        <p>{training.location.url ? <a className="underline" href={training.location.url}>{training.location.name}</a> : training.location.name}</p>
        <p>{`${training.season === 'winter' ? 'Winter' : 'Summer'} season · ${TRAINING_STATE_LABELS[training.state]}`}</p>
      </Card>
      <Card title="Announcement">
        <Announcement announcement={announcement} />
        {count && <PlayersIn count={count.count} needed={count.threshold} />}
        <p>{`Reminder to the team: ${checkText(checks.attendanceReminder, 'if players are missing')}`}</p>
        <p>{`Alert to the trainers: ${checkText(checks.cancellationNotice, 'if players are still missing')}`}</p>
      </Card>
      <Card title="Rules quiz">
        <p>{quiz.enabled ? `An ${quiz.mode} question goes out the day before each training` : 'Off'}</p>
        {quiz.enabled && quiz.answerDue && (
          <p>
            {'Answer to '}
            <Link to="/quiz/$id" params={{ id: quiz.answerDue.questionId }} className="underline">the last question</Link>
            {` goes out ${formatDateTime(quiz.answerDue.at)}`}
          </p>
        )}
      </Card>
      <Card title="Quiz review">
        <Link to="/requests" className="underline">{`${counted(waiting, 'change')} waiting for a review`}</Link>
        {flagging && <Link to="/quiz" search={FLAGGED} className="underline">{counted(flagged, 'flagged question')}</Link>}
      </Card>
      {bot && (
        <Card title="Bot health">
          <ul>
            {Object.entries(bot.health).map(([name, { status, error }]) => (
              <li key={name} title={error} className={status === 'down' ? 'text-red-700' : undefined}>
                {`${DEPENDENCY_NAMES[name] ?? name}: ${HEALTH_LABELS[status]}`}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted-foreground">{`Version ${bot.version}, running since ${formatDateTime(bot.startedAt)}`}</p>
        </Card>
      )}
    </div>
  )
}
