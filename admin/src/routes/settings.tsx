import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { botSettingsSchema, trainingSettingsSchema } from '#contract'
import { useCan } from '@/auth'
import { useAppForm } from '@/components/form'
import { buttonVariants } from '@/components/ui/button'

const TRAINING_TABS = ['attendance', 'winter', 'summer'] as const
type TrainingTab = typeof TRAINING_TABS[number]
type Season = Exclude<TrainingTab, 'attendance'>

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

/** What the server refused, field by field, in the schema's words. */
const refusal = (error: Error | null): string | undefined => {
  if (!error) return undefined
  const issues = error instanceof ORPCError ? (error.data as { issues?: { message: string; path?: (string | number)[] }[] } | undefined)?.issues : undefined
  return issues?.map(({ message, path }) => `${path?.join('.') ?? ''}: ${message}`).join('; ') ?? error.message
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border p-4">
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}

function Settings() {
  const { tab = 'attendance' } = Route.useSearch()
  const can = useCan()
  return (
    <div className="flex flex-col gap-4">
      <nav className="flex gap-4 text-sm">
        {(can('editBotSettings') ? TABS : TRAINING_TABS).map(name => <Link key={name} to="/settings" search={{ tab: name }} className={name === tab ? 'font-medium underline' : undefined}>{TAB_LABELS[name]}</Link>)}
      </nav>
      {tab === 'bot' ? <BotSettings /> : <TrainingSettings tab={tab} />}
    </div>
  )
}

function BotSettings() {
  const { orpc, queryClient } = Route.useRouteContext()
  const { data: settings } = useSuspenseQuery(orpc.botSettings.queryOptions())
  const save = useMutation(orpc.updateBotSettings.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  const form = useAppForm({
    defaultValues: settings,
    validators: { onChange: botSettingsSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })
  return (
    <form.AppForm>
      <form.SavedForm saved={save.isSuccess} refused={refusal(save.error)}>
        <Group title="Messages">
          <form.AppField name="enableTrainerMessages">{field => <field.CheckboxField label="Write to the trainer chat" hint="Who can coach, too few players, quiz requests." />}</form.AppField>
          <form.AppField name="llmEnabled">{field => <field.CheckboxField label="Let AI write the messages" hint="Off: the bot uses its fixed texts." />}</form.AppField>
        </Group>
        <Group title="Rules quiz">
          <form.AppField name="rulesQuiz.enabled">{field => <field.CheckboxField label="Ask a question the day before each training" />}</form.AppField>
          <form.AppField name="rulesQuiz.answerDelayMinutes">{field => <field.NumberField label="Give the answer" unit="minutes after the question" />}</form.AppField>
          <form.AppField name="rulesQuiz.signalsEveryOther">{field => <field.CheckboxField label="Every other question is a hand signal" />}</form.AppField>
        </Group>
      </form.SavedForm>
    </form.AppForm>
  )
}

function TrainingSettings({ tab }: { tab: TrainingTab }) {
  const { orpc, queryClient } = Route.useRouteContext()
  const { data: settings } = useSuspenseQuery(orpc.trainingSettings.queryOptions())
  const save = useMutation(orpc.updateTrainingSettings.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  const form = useAppForm({
    defaultValues: settings,
    validators: { onChange: trainingSettingsSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })

  const seasonFields = (season: Season) => (
    <>
      <Group title="Season">
        <form.AppField name={`seasons.${season}.startDate`}>{field => <field.YearlyDateField label="Starts every year on" hint="The season runs until the other one starts." />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.name`}>{field => <field.TextField label="Place" />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.url`}>{field => <field.TextField label="Map link" optional />}</form.AppField>
        <form.AppField name={`seasons.${season}.minAttendance`}>{field => <field.NumberField label="Players needed" hint="With fewer, the bot reminds the team, then alerts the trainers." />}</form.AppField>
        <form.AppField name={`seasons.${season}.throwingMinutesBefore`}>{field => <field.NumberField label="Throwing starts" unit="minutes before the training" hint="0 for no throwing." />}</form.AppField>
        <form.AppField name={`seasons.${season}.keyRequestEnabled`}>{field => <field.CheckboxField label="Ask who brings the hall key" />}</form.AppField>
      </Group>
      <Group title="Weekly trainings">
        <form.AppField name={`seasons.${season}.practices`} mode="array">
          {practices => (
            <>
              {practices.state.value.map(({ day }, index) => (
                <div key={day} className="flex items-end gap-3">
                  <form.AppField name={`seasons.${season}.practices[${index}].day`}>{field => <field.WeekdayField label="Day" />}</form.AppField>
                  <form.AppField name={`seasons.${season}.practices[${index}].time`}>{field => <field.TimeField label="Start time" />}</form.AppField>
                  <button type="button" onClick={() => { practices.removeValue(index) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Remove</button>
                </div>
              ))}
              <practices.Errors />
              <button type="button" onClick={() => { practices.pushValue({ day: 0, time: { hour: 19, minute: 0 } }) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Add a weekly training</button>
            </>
          )}
        </form.AppField>
      </Group>
    </>
  )

  return (
    <form.AppForm>
      <form.SavedForm saved={save.isSuccess} refused={refusal(save.error)}>
        {tab === 'attendance'
          ? (
              <Group title="Reminders">
                <form.AppField name="attendance.reminderHoursBefore">{field => <field.NumberField label="Remind the team if players are missing" unit="hours before the training" />}</form.AppField>
                <form.AppField name="attendance.cancelHoursBefore">{field => <field.NumberField label="Alert the trainers if players are still missing" unit="hours before the training" hint="It suggests cancelling. The bot never cancels by itself." />}</form.AppField>
              </Group>
            )
          : seasonFields(tab)}
      </form.SavedForm>
    </form.AppForm>
  )
}
