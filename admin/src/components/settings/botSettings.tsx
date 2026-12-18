import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { botSettingsSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { Group } from '@/components/settings/group'
import { fieldErrorsText } from '@/errors'

export function BotSettings() {
  const { orpc } = useRouteContext({ from: '__root__' })
  const { data: settings } = useSuspenseQuery(orpc.botSettings.queryOptions())
  const save = useMutation(orpc.updateBotSettings.mutationOptions())
  const form = useAppForm({
    defaultValues: settings,
    validators: { onChange: botSettingsSchema },
    listeners: { onChange: () => { save.reset() } },
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })
  return (
    <form.AppForm>
      <form.SavedForm saved={save.isSuccess} refused={save.error ? fieldErrorsText(save.error) : undefined}>
        <Group title="Messages">
          <form.AppField name="enableTrainerMessages">{field => <field.CheckboxField label="Write to the trainer chat" hint="Who can coach, too few players, quiz requests." />}</form.AppField>
          <form.AppField name="llmEnabled">{field => <field.CheckboxField label="Let AI write the messages" hint="Off: the bot uses its fixed texts." />}</form.AppField>
        </Group>
        <Group title="Rules quiz">
          <form.AppField name="rulesQuiz.enabled">{field => <field.CheckboxField label="Ask a question the day before each training" />}</form.AppField>
          <form.AppField name="rulesQuiz.answerDelayMinutes">{field => <field.NumberField label="Give the answer" unit="minutes after the question" />}</form.AppField>
          <form.AppField name="rulesQuiz.signalsEveryOther">{field => <field.CheckboxField label="Every other question is a hand signal" />}</form.AppField>
        </Group>
        <Group title="Data retention">
          <form.AppField name="purge.retentionDays">{field => <field.NumberField label="Keep the training posts and 👍" unit="days after the training" hint="How far back players see their own attendance." />}</form.AppField>
          <form.AppField name="purge.enabled">{field => <field.CheckboxField label="Delete them after that" hint="Off: the weekly purge only counts what it would delete." />}</form.AppField>
        </Group>
        <Group title="Shared calendar">
          <form.AppField name="sharedCalendarLink">{field => <field.TextField label="Public link" hint="Shown on the Calendar page, for people to subscribe to." optional />}</form.AppField>
        </Group>
      </form.SavedForm>
    </form.AppForm>
  )
}
