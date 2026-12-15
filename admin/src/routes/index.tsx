import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarDays, CircleQuestionMark, ClipboardCheck, HeartPulse, type LucideIcon, Megaphone } from 'lucide-react'
import { type ReactNode } from 'react'
import { PlayersIn } from '@/components/playersIn'
import { matchesFilters } from '@/components/quizFilters'
import { useJump } from '@/components/ui/useJump'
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
const FLAGGED = { status: 'flagged' } as const
const POSTED = 'Posted in the team chat'
const HEALTH_LABELS = { ok: 'working', down: 'not working', disabled: 'off' }

const counted = (count: number, noun: string): string => `${count === 0 ? 'No' : count} ${noun}${count === 1 ? '' : 's'}`

function Card({ title, icon: Icon, color, children }: { title: string; icon: LucideIcon; color: string; children: ReactNode }) {
  const { jump, land, jumpClass } = useJump()
  return (
    <section onMouseEnter={jump} className="grow basis-80 rounded-md border border-border bg-card p-4">
      <h2 className="mb-3 flex items-center gap-2 font-semibold">
        <span onAnimationEnd={land} className={`flex size-9 items-center justify-center rounded-full ${jumpClass} ${color}`}><Icon aria-hidden className="size-5" /></span>
        {title}
      </h2>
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

const answerText = (answerDue: OverviewData['quiz']['answerDue'], answered: boolean): string => {
  if (answerDue) return `Answer goes out ${formatDateTime(answerDue.at)}`
  return answered ? 'Answer posted' : 'No answer posted'
}

/** Nothing for a poll whose votes the bot never got, such as one posted before it kept them. */
const votesText = (votes: NonNullable<OverviewData['quiz']['latest']>['votes']): string | undefined => {
  if (!votes) return undefined
  return votes.voters === 0 ? 'No votes yet' : `${votes.correct} of ${votes.voters} right (${Math.round(100 * votes.correct / votes.voters)}%)`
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
    <div className="flex flex-wrap gap-4">
      <Card title="Next training" icon={CalendarDays} color="bg-tram">
        <p className="text-xl font-bold">{formatDateTime(training.startsAt)}</p>
        <p>{training.location.url ? <a className="underline" href={training.location.url}>{training.location.name}</a> : training.location.name}</p>
        <p>{`${training.season === 'winter' ? 'Winter' : 'Summer'} season · ${TRAINING_STATE_LABELS[training.state]}`}</p>
      </Card>
      <Card title="Announcement" icon={Megaphone} color="bg-[#f08a3c]">
        <Announcement announcement={announcement} />
        {count && <PlayersIn count={count.count} needed={count.threshold} />}
        <p>{`Reminder to the team: ${checkText(checks.attendanceReminder, 'if players are missing')}`}</p>
        <p>{`Alert to the trainers: ${checkText(checks.cancellationNotice, 'if players are still missing')}`}</p>
      </Card>
      <Card title="Rules quiz" icon={CircleQuestionMark} color="bg-[#8cbf5a]">
        <p>{quiz.enabled ? `An ${quiz.mode} question goes out the day before each training` : 'Off'}</p>
        {quiz.latest && (
          <>
            <p>{`Last asked ${formatDateTime(quiz.latest.askedAt)}:`}</p>
            <Link to="/quiz/$id" params={{ id: quiz.latest.questionId }} className="line-clamp-2 underline">{quiz.latest.question ?? quiz.latest.questionId}</Link>
            <p>{[votesText(quiz.latest.votes), answerText(quiz.enabled ? quiz.answerDue : null, quiz.latest.answered)].filter(Boolean).join(' · ')}</p>
          </>
        )}
      </Card>
      <Card title="Quiz review" icon={ClipboardCheck} color="bg-[#f4a6bd]">
        <Link to="/requests" className="underline">{`${counted(waiting, 'change')} waiting for a review`}</Link>
        {flagging && <Link to="/quiz" search={FLAGGED} className="underline">{counted(flagged, 'flagged question')}</Link>}
      </Card>
      {bot && (
        <Card title="Bot health" icon={HeartPulse} color="bg-[#7fc4cc]">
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
