import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CircleQuestionMark, ClipboardCheck, HeartPulse, Megaphone, Trophy } from 'lucide-react'
import { PlayersIn } from '@/features/trainings/playersIn'
import { matchesFilters } from '@/features/quiz/quizFilters'
import { isPast, toAnswer } from '@/features/tournaments/tournamentSummary'
import { Card, CardTitle } from '@/components/ui/card'
import { Page } from '@/components/ui/page'
import { Pill } from '@/components/ui/pill'
import { Speech } from '@/components/ui/speech'
import { formatVotes } from '@/features/quiz/labels'
import { TRAINING_STATE_LABELS } from '@/features/trainings/labels'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'

export const Route = createFileRoute('/')({
  loader: ({ context: { orpc, queryClient } }) => Promise.all([
    queryClient.ensureQueryData(orpc.overview.queryOptions()),
    queryClient.ensureQueryData(orpc.quizRequests.queryOptions()),
    queryClient.ensureQueryData(orpc.quizQuestions.queryOptions()),
    queryClient.ensureQueryData(orpc.tournaments.queryOptions())
  ]),
  component: Overview
})

type OverviewData = ApiOutputs['overview']
type Check = OverviewData['checks']['attendanceReminder']

const DEPENDENCY_NAMES: Record<string, string> = { telegram: 'Telegram', database: 'Database', reactions: 'Team chat 👍 (the bot must be admin there)', ollama: 'AI-written messages (Ollama)' }
// What the link opens, so its count is the list's
const FLAGGED = { status: 'flagged' } as const
const POSTED = 'Posted in the team chat'
const HEALTH_LABELS = { ok: 'working', down: 'not working', disabled: 'off' }
const HEALTH_TONES = { ok: 'success', down: 'danger', disabled: 'neutral' } as const

const counted = (count: number, noun: string): string => `${count === 0 ? 'No' : count} ${noun}${count === 1 ? '' : 's'}`

const checkText = (check: Check, condition: string): string => {
  if (!check) return 'planned once the announcement is posted'
  switch (check.state) {
    case 'armed': return `${formatDateTime(check.at)}, ${condition}`
    // Not "sent": with enough players, nothing is
    case 'fired': return `checked ${formatDateTime(check.at)}, goes out only ${condition}`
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
  return votes.voters === 0 ? 'No votes yet' : formatVotes(votes)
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

/** How to say you come, on the announcement itself, once it is posted. */
function HowToJoin({ announcement }: { announcement: OverviewData['announcement'] }) {
  if (announcement.state !== 'posted') return null
  return <p>{announcement.link ? <a className="link" href={announcement.link}>Coming? Give a 👍 on the announcement</a> : 'Coming? Give a 👍 on the announcement in the team chat.'}</p>
}

/** What everyone opens the panel for: when, where, and whether there are enough of us. */
function NextTraining() {
  const orpc = useOrpc()
  const { data: { training, count, announcement, joined } } = useSuspenseQuery(orpc.overview.queryOptions({ select: ({ training, count, announcement, joined }) => ({ training, count, announcement, joined }) }))
  return (
    <Speech>
      <h2 className="text-base font-bold">Next training</h2>
      <p className="font-ink text-4xl leading-none sm:text-5xl">{formatDateTime(training.startsAt)}</p>
      {training.title && <p className="text-lg font-bold">{training.title}</p>}
      <p>{training.location.url ? <a className="link" href={training.location.url}>{training.location.name}</a> : training.location.name}</p>
      <p className="text-sm text-muted-foreground">{`${training.season === 'winter' ? 'Winter' : 'Summer'} season · ${TRAINING_STATE_LABELS[training.state]}`}</p>
      {count && <PlayersIn count={count.count} needed={count.threshold} />}
      {!joined && training.state !== 'cancelled' && <HowToJoin announcement={announcement} />}
    </Speech>
  )
}

function TournamentsCard() {
  const orpc = useOrpc()
  const { data: ahead } = useSuspenseQuery(orpc.tournaments.queryOptions({ select: tournaments => tournaments.filter(tournament => !isPast(tournament)) }))
  const waiting = ahead.filter(toAnswer).length
  const text = ahead.length === 0 ? 'No tournament ahead' : 'None waits for your answer'
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={Trophy}>Tournaments</CardTitle>
      {waiting > 0
        ? <Link to="/tournaments" search={{ answer: 'open' }} className="link">{waiting === 1 ? '1 tournament waits for your answer' : `${waiting} tournaments wait for your answer`}</Link>
        : <p>{text}</p>}
    </Card>
  )
}

function AnnouncementCard() {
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

function QuizCard() {
  const orpc = useOrpc()
  const { data: quiz } = useSuspenseQuery(orpc.overview.queryOptions({ select: ({ quiz }) => quiz }))
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={CircleQuestionMark}>Rules quiz</CardTitle>
      <p>{quiz.enabled ? `An ${quiz.mode} question goes out the day before each training, at its time` : 'Off: no question goes out'}</p>
      {quiz.latest && (
        <>
          <p>{`Last asked ${formatDateTime(quiz.latest.askedAt)}:`}</p>
          <Link to="/quiz/$id" params={{ id: quiz.latest.questionId }} className="line-clamp-2 link">{quiz.latest.question ?? quiz.latest.questionId}</Link>
          <p>{[votesText(quiz.latest.votes), answerText(quiz.enabled ? quiz.answerDue : null, quiz.latest.answered)].filter(Boolean).join(' · ')}</p>
        </>
      )}
    </Card>
  )
}

function ReviewCard() {
  const orpc = useOrpc()
  const { data: waiting } = useSuspenseQuery(orpc.quizRequests.queryOptions({ select: requests => requests.filter(({ status }) => status === 'pending').length }))
  const { data: flagged } = useSuspenseQuery(orpc.quizQuestions.queryOptions({ select: ({ questions }) => questions.filter(matchesFilters(FLAGGED)).length }))
  return (
    <Card className="flex flex-col gap-1.5">
      <CardTitle icon={ClipboardCheck}>Quiz review</CardTitle>
      <Link to="/requests" className="link">{`${counted(waiting, 'change')} waiting for a review`}</Link>
      <Link to="/quiz" search={FLAGGED} className="link">{counted(flagged, 'flagged question')}</Link>
    </Card>
  )
}

/** Only for whoever may see how the bot runs. */
function HealthCard() {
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

function Overview() {
  return (
    <Page title="Overview">
      <div className="grid items-center gap-4 lg:grid-cols-2">
        <NextTraining />
        <div className="flex flex-col gap-4">
          <TournamentsCard />
          <AnnouncementCard />
        </div>
      </div>
      <div className="flex flex-wrap gap-4 *:grow *:basis-80">
        <QuizCard />
        <ReviewCard />
        <HealthCard />
      </div>
    </Page>
  )
}
