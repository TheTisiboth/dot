import { useStore } from '@tanstack/react-form'
import { withForm } from '@/components/ui/forms/form'
import { SettingsSection } from './settingsSection'
import { trainerForm } from './trainerForm'

export const TacticsSection = withForm({
  ...trainerForm,
  render: function TacticsSection({ form }) {
    const enabled = useStore(form.store, ({ values }) => values.tactics.postsEnabled)
    return (
      <SettingsSection
        title="Tactics"
        summary={enabled ? 'Posted and pinned when added' : 'Off. New ones are on the panel only'}
        toggle={<form.AppField name="tactics.postsEnabled">{field => <field.SwitchField label="Post and pin new tactics" />}</form.AppField>}
      />
    )
  }
})
