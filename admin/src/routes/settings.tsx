import { ORPCError } from '@orpc/client'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { teamSettingsSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { buttonVariants } from '@/components/ui/button'

const TABS = ['general', 'winter', 'summer'] as const
type Tab = typeof TABS[number]
type Season = Exclude<Tab, 'general'>

const TAB_LABELS: Record<Tab, string> = { general: 'General', winter: 'Winter season', summer: 'Summer season' }

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => ({ tab: TABS.find(tab => tab === search.tab) }),
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.settings.queryOptions()),
  component: Settings
})

/** What the server refused, field by field, in the schema's words. */
const refusal = (error: Error): string => {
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
  const { orpc, queryClient } = Route.useRouteContext()
  const { tab = 'general' } = Route.useSearch()
  const { data: settings } = useSuspenseQuery(orpc.settings.queryOptions())
  const save = useMutation(orpc.updateSettings.mutationOptions({
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: orpc.key() }) }
  }))
  const form = useAppForm({
    defaultValues: settings,
    validators: { onChange: teamSettingsSchema },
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
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={event => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <nav className="flex gap-4 text-sm">
        {TABS.map(name => <Link key={name} to="/settings" search={{ tab: name }} className={name === tab ? 'font-medium underline' : undefined}>{TAB_LABELS[name]}</Link>)}
      </nav>
      {tab === 'general'
        ? (
            <>
              <Group title="Attendance checks">
                <form.AppField name="attendance.reminderHoursBefore">{field => <field.NumberField label="Reminder, hours before" />}</form.AppField>
                <form.AppField name="attendance.cancelHoursBefore">{field => <field.NumberField label="Cancellation, hours before" />}</form.AppField>
              </Group>
              <Group title="Features">
                <form.AppField name="enableTrainerMessages">{field => <field.CheckboxField label="Messages to the trainers" />}</form.AppField>
                <form.AppField name="llmEnabled">{field => <field.CheckboxField label="LLM-written messages" />}</form.AppField>
              </Group>
              <Group title="Rules quiz">
                <form.AppField name="rulesQuiz.enabled">{field => <field.CheckboxField label="Rules quiz" />}</form.AppField>
                <form.AppField name="rulesQuiz.answerDelayMinutes">{field => <field.NumberField label="Answer, minutes after" />}</form.AppField>
                <form.AppField name="rulesQuiz.signalsEveryOther">{field => <field.CheckboxField label="Signals question every other time" />}</form.AppField>
              </Group>
            </>
          )
        : seasonFields(tab)}
      <form.Subscribe selector={state => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <div className="flex items-center gap-3">
            <button type="submit" disabled={!canSubmit || isSubmitting} className={buttonVariants()}>Save</button>
            {save.isSuccess && <p role="status" className="text-sm">Saved, in effect now</p>}
          </div>
        )}
      </form.Subscribe>
      {save.error && <p role="alert" className="text-sm text-red-700">{refusal(save.error)}</p>}
    </form>
  )
}
