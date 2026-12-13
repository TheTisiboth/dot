import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { botSettingsSchema, trainingSettingsSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { buttonVariants } from '@/components/ui/button'

const TRAINING_TABS = ['attendance', 'winter', 'summer'] as const
type TrainingTab = typeof TRAINING_TABS[number]
type Season = Exclude<TrainingTab, 'attendance'>

const TABS = [...TRAINING_TABS, 'bot'] as const
type Tab = typeof TABS[number]

const TAB_LABELS: Record<Tab, string> = { attendance: 'Attendance checks', winter: 'Winter season', summer: 'Summer season', bot: 'Bot' }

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
  const { orpc } = Route.useRouteContext()
  const { tab = 'attendance' } = Route.useSearch()
  const { data: me } = useSuspenseQuery(orpc.me.queryOptions())
  return (
    <div className="flex flex-col gap-4">
      <nav className="flex gap-4 text-sm">
        {(me.roles.includes('admin') ? TABS : TRAINING_TABS).map(name => <Link key={name} to="/settings" search={{ tab: name }} className={name === tab ? 'font-medium underline' : undefined}>{TAB_LABELS[name]}</Link>)}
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
        <Group title="Features">
          <form.AppField name="enableTrainerMessages">{field => <field.CheckboxField label="Messages to the trainers" />}</form.AppField>
          <form.AppField name="llmEnabled">{field => <field.CheckboxField label="LLM-written messages" />}</form.AppField>
        </Group>
        <Group title="Rules quiz">
          <form.AppField name="rulesQuiz.enabled">{field => <field.CheckboxField label="Rules quiz" />}</form.AppField>
          <form.AppField name="rulesQuiz.answerDelayMinutes">{field => <field.NumberField label="Answer, minutes after" />}</form.AppField>
          <form.AppField name="rulesQuiz.signalsEveryOther">{field => <field.CheckboxField label="Signals question every other time" />}</form.AppField>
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
        <div className="flex gap-3">
          <form.AppField name={`seasons.${season}.startDate.month`}>{field => <field.NumberField label="Starts, month" />}</form.AppField>
          <form.AppField name={`seasons.${season}.startDate.day`}>{field => <field.NumberField label="Starts, day" />}</form.AppField>
        </div>
        <form.AppField name={`seasons.${season}.startDate`}>{field => <field.Errors />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.name`}>{field => <field.TextField label="Place" />}</form.AppField>
        <form.AppField name={`seasons.${season}.location.url`}>{field => <field.TextField label="Map link" optional />}</form.AppField>
        <form.AppField name={`seasons.${season}.minAttendance`}>{field => <field.NumberField label="Players needed" />}</form.AppField>
        <form.AppField name={`seasons.${season}.throwingMinutesBefore`}>{field => <field.NumberField label="Throwing, minutes before" />}</form.AppField>
        <form.AppField name={`seasons.${season}.keyRequestEnabled`}>{field => <field.CheckboxField label="Ask who brings the key" />}</form.AppField>
      </Group>
      <Group title="Practices">
        <form.AppField name={`seasons.${season}.practices`} mode="array">
          {practices => (
            <>
              {practices.state.value.map(({ day }, index) => (
                <div key={day} className="flex items-end gap-3">
                  <form.AppField name={`seasons.${season}.practices[${index}].day`}>{field => <field.WeekdayField label="Day" />}</form.AppField>
                  <form.AppField name={`seasons.${season}.practices[${index}].time`}>{field => <field.TimeField label="Start" />}</form.AppField>
                  <button type="button" onClick={() => { practices.removeValue(index) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Remove</button>
                </div>
              ))}
              <practices.Errors />
              <button type="button" onClick={() => { practices.pushValue({ day: 0, time: { hour: 19, minute: 0 } }) }} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Add a practice</button>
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
              <Group title="Attendance checks">
                <form.AppField name="attendance.reminderHoursBefore">{field => <field.NumberField label="Reminder, hours before" />}</form.AppField>
                <form.AppField name="attendance.cancelHoursBefore">{field => <field.NumberField label="Cancellation, hours before" />}</form.AppField>
              </Group>
            )
          : seasonFields(tab)}
      </form.SavedForm>
    </form.AppForm>
  )
}
