import { Plus } from 'lucide-react'
import { TACTIC_MODES, tacticSchema } from '#contract'
import { Button } from '@/components/ui/actions/button'
import { checkedBy, withForm } from '@/components/ui/forms/form'
import { FieldGroup } from '@/components/ui/forms/fieldGroup'
import { EditableList } from '@/components/ui/forms/editableList'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from './labels'
import { NEW_TACTIC } from './tactic'

const options = { defaultValues: NEW_TACTIC, ...checkedBy(tacticSchema) }

/** What it is and how it works. */
export const AboutFields = withForm({
  ...options,
  render: function AboutFields({ form }) {
    return (
      <FieldGroup title="The tactic">
        <form.AppField name="title">{field => <field.TextField label="Title" />}</form.AppField>
        <form.AppField name="side">{field => <field.RadioField legend="Offence / defence" labels={SIDE_LABELS} />}</form.AppField>
        <form.AppField name="modes">{field => <field.ChoicesField label="Indoor / outdoor" choices={TACTIC_MODES} labels={TACTIC_MODE_LABELS} />}</form.AppField>
        <form.AppField name="summary">{field => <field.TextField label="Summary" hint="One line, for the list and link previews, which anyone can read" />}</form.AppField>
        <form.AppField name="description">{field => <field.TextField label="How it works" multiline rows={10} hint="Variants go here too, like how it changes against a box offence" />}</form.AppField>
        <form.AppField name="goals">{field => <field.LinesField label="Goals (optional)" hint="One a line" />}</form.AppField>
        <form.AppField name="aliases">{field => <field.LinesField label="Also known as (optional)" hint="One a line. The search finds the tactic by these too" />}</form.AppField>
      </FieldGroup>
    )
  }
})

export const RoleFields = withForm({
  ...options,
  render: function RoleFields({ form }) {
    return (
      <FieldGroup title="Roles">
        <form.AppField name="roles" mode="array">
          {field => (
            <>
              <EditableList items={field.state.value} onMove={field.moveValue} onRemove={field.removeValue}>
                {(_, index) => (
                  <>
                    <form.AppField name={`roles[${index}].name`}>{name => <name.TextField label="Role" placeholder="Mark" />}</form.AppField>
                    <form.AppField name={`roles[${index}].job`}>{job => <job.TextField label="What they do" multiline />}</form.AppField>
                  </>
                )}
              </EditableList>
              <Button variant="outline" size="sm" icon={Plus} className="self-start" onClick={() => { field.pushValue({ name: '', job: '' }) }}>Add a role</Button>
              <field.Errors />
            </>
          )}
        </form.AppField>
      </FieldGroup>
    )
  }
})

export const LinkFields = withForm({
  ...options,
  render: function LinkFields({ form }) {
    return (
      <FieldGroup title="Links">
        <form.AppField name="links" mode="array">
          {field => (
            <>
              <EditableList items={field.state.value} onRemove={field.removeValue}>
                {(_, index) => (
                  <>
                    <form.AppField name={`links[${index}].label`}>{label => <label.TextField label="Name" />}</form.AppField>
                    <form.AppField name={`links[${index}].url`}>{url => <url.TextField label="Link" placeholder="https://" />}</form.AppField>
                  </>
                )}
              </EditableList>
              <Button variant="outline" size="sm" icon={Plus} className="self-start" onClick={() => { field.pushValue({ label: '', url: '' }) }}>Add a link</Button>
              <field.Errors />
            </>
          )}
        </form.AppField>
      </FieldGroup>
    )
  }
})
