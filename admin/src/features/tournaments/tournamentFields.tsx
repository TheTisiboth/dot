import { tournamentSchema } from '#contract'
import { FieldGroup } from '@/components/ui/forms/fieldGroup'
import { checkedBy, withForm } from '@/components/ui/forms/form'
import { type ApiClient, type ApiOutputs } from '@/lib/orpc'
import { DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, SURFACE_LABELS } from './labels'

/** `withAnswers` is asked when adding only: an edit posts nothing new. `captainIds` when editing only: a new one has no players yet. */
export type TournamentDraft = Parameters<ApiClient['addTournament']>[0]['details'] & { withAnswers?: boolean; captainIds?: number[] }

export const NEW_TOURNAMENT: TournamentDraft = { name: '', startDate: '', location: '', applicantIds: [], withAnswers: true }

const options = { defaultValues: NEW_TOURNAMENT, ...checkedBy(tournamentSchema) }

/** What it is called, when and where. */
export const EventFields = withForm({
  ...options,
  render: function EventFields({ form }) {
    return (
      <FieldGroup title="The tournament">
        <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="startDate">{field => <field.DateField label="First day" />}</form.AppField>
          <form.Subscribe selector={state => state.values.startDate}>
            {startDate => <form.AppField name="endDate">{field => <field.DateField label="Last day" optional from={startDate} fallback={startDate} />}</form.AppField>}
          </form.Subscribe>
        </div>
        <p className="text-sm text-muted-foreground">Two weekends? Add it twice, so each has its own players.</p>
        <form.AppField name="location">{field => <field.TextField label="City" />}</form.AppField>
        <form.AppField name="locationUrl">{field => <field.TextField label="Map link" optional />}</form.AppField>
      </FieldGroup>
    )
  }
})

/** Who applies and by when; `adding`, whether the team can answer in the chat. */
export const ApplicationFields = withForm({
  ...options,
  props: { adding: false, members: [] as ApiOutputs['tournamentMembers'] },
  render: function ApplicationFields({ form, adding, members }) {
    return (
      <FieldGroup title="Our application">
        <form.AppField name="applicantIds">{field => <field.MembersField label="In charge of applying" members={members} hint="Not in the list? They need to log in to the panel once." />}</form.AppField>
        <form.AppField name="applyBy">{field => <field.DateField label="Apply by" optional hint="Empty if not announced yet" />}</form.AppField>
        {adding && <form.AppField name="withAnswers">{field => <field.CheckboxField label="Let the team answer in the tournament chat" hint="Unticked, the post there only announces it" />}</form.AppField>}
      </FieldGroup>
    )
  }
})

/** How it is played, what it costs and where to read more. */
export const DetailFields = withForm({
  ...options,
  render: function DetailFields({ form }) {
    return (
      <FieldGroup title="Details, if you know them already">
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="division">{field => <field.OptionalSelectField label="Division" labels={DIVISION_LABELS} />}</form.AppField>
          <form.AppField name="format">{field => <field.OptionalSelectField label="Players on the field" labels={FORMAT_LABELS} />}</form.AppField>
          <form.AppField name="surface">{field => <field.OptionalSelectField label="Surface" labels={SURFACE_LABELS} />}</form.AppField>
          <form.AppField name="level">{field => <field.OptionalSelectField label="Level" labels={LEVEL_LABELS} />}</form.AppField>
          <form.AppField name="teamFee">{field => <field.NumberField label="Team fee" unit="€" step={0.01} optional />}</form.AppField>
          <form.AppField name="playerFee">{field => <field.NumberField label="Player fee" unit="€" step={0.01} optional />}</form.AppField>
        </div>
        <form.AppField name="website">{field => <field.TextField label="Website" optional />}</form.AppField>
        <form.AppField name="telegramGroup">{field => <field.TextField label="Link to its Telegram group" optional />}</form.AppField>
        <form.AppField name="timePlan">{field => <field.TextField label="Link to its time plan" optional hint="When each game is played" />}</form.AppField>
        <form.AppField name="notes">{field => <field.TextField label="More info" optional multiline />}</form.AppField>
      </FieldGroup>
    )
  }
})
