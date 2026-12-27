import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useStore } from '@tanstack/react-form'
import { botSettingsSchema } from '#contract'
import { SavedForm } from './savedForm'
import { type SectionName, isInvalid, numberText } from './sections'
import { SettingsSection, SettingsSections } from './settingsSection'
import { useSettingsForm } from './useSettingsForm'
import { useOrpc } from '@/lib/orpc'

/** How the bot works: for admins only. */
export function BotSettings({ opened }: { opened: SectionName | undefined }) {
  const orpc = useOrpc()
  const { data: settings } = useSuspenseQuery(orpc.botSettings.queryOptions())
  const save = useMutation(orpc.updateBotSettings.mutationOptions())
  const { form, outcome } = useSettingsForm(settings, botSettingsSchema, save)
  const { values: { llmEnabled, purge, sharedCalendarLink }, errors } = useStore(form.store)
  return (
    <form.AppForm>
      <SavedForm {...outcome}>
        <SettingsSections title="Technical, for admins">
          <SettingsSection
            title="AI-written messages"
            summary={llmEnabled ? 'AI writes the training messages' : 'Off. The bot uses its fixed texts'}
            toggle={<form.AppField name="llmEnabled">{field => <field.SwitchField label="Let AI write the messages" />}</form.AppField>}
          />
          <SettingsSection
            title="Old training data"
            name="data"
            opened={opened}
            invalid={isInvalid(errors, ['purge'])}
            summary={purge.enabled ? `Training posts and 👍 deleted after ${numberText(purge.retentionDays)} days` : 'Training posts and 👍 are never deleted'}
          >
            <form.AppField name="purge.enabled">{field => <field.CheckboxField label="Delete old training posts and 👍" hint="Off: nothing is deleted. The bot only counts each week what it would delete." />}</form.AppField>
            <form.AppField name="purge.retentionDays">{field => <field.NumberField label="Keep them" unit="days after the training" hint="How far back players see their own attendance." />}</form.AppField>
          </SettingsSection>
          <SettingsSection
            title="Shared calendar"
            name="calendar"
            opened={opened}
            invalid={isInvalid(errors, ['sharedCalendarLink'])}
            summary={sharedCalendarLink === undefined ? 'No public link' : 'Its public link is on the Calendar page'}
          >
            <form.AppField name="sharedCalendarLink">{field => <field.TextField label="Public link" hint="Shown on the Calendar page, for people to subscribe to." optional />}</form.AppField>
          </SettingsSection>
        </SettingsSections>
      </SavedForm>
    </form.AppForm>
  )
}
