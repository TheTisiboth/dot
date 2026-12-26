import { revalidateLogic } from '@tanstack/react-form'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate} from '@tanstack/react-router'
import { tournamentSchema } from '#contract'
import { useAppForm } from '@/components/ui/form'
import { Alert } from '@/components/ui/alert'
import { Group } from '@/components/ui/group'
import { Refusal } from '@/components/ui/refusal'
import { DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, SURFACE_LABELS } from './labels'
import { type ApiClient, type ApiOutputs, useOrpc } from '@/lib/orpc'

type Added = Parameters<ApiClient['addTournament']>[0]
/** `withAnswers` is asked when adding only: an edit posts nothing new. `captainIds` when editing only: a new one has no players yet. */
type Draft = Added['details'] & { withAnswers?: boolean; captainIds?: number[] }
type Saved = Pick<ApiOutputs['addTournament'], 'id'> & Partial<ApiOutputs['addTournament']>

/** Add a tournament, or edit the `stored` one, whose captains are some of `candidates`. Its status is changed on its page, never here. */
export function TournamentForm({ draft, stored }: { draft: Draft; stored?: { id: number; version: number; candidates: Array<{ id: number; name: string }> } }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const { data: members } = useSuspenseQuery(orpc.tournamentMembers.queryOptions())
  const save = useMutation({
    mutationFn: async ({ details, withAnswers, captainIds }: Added & { captainIds?: number[] }): Promise<Saved> => stored ? await orpc.updateTournament.call({ id: stored.id, baseVersion: stored.version, details, captainIds }) : await orpc.addTournament.call({ details, withAnswers }),
    onSuccess: async ({ id, teamTold }) => { if (teamTold !== 'failed') await navigate({ to: '/tournaments/$id', params: { id: String(id) } }) }
  })
  const form = useAppForm({
    defaultValues: draft,
    // Errors wait for the first Add or Save, then go as each field is fixed
    validationLogic: revalidateLogic(),
    validators: { onDynamic: tournamentSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync({ details: tournamentSchema.parse(value), withAnswers: value.withAnswers === true, captainIds: value.captainIds }) }
  })

  if (save.data?.teamTold === 'failed') return (
    <div className="flex flex-col items-start gap-2 text-sm">
      <Alert>Saved, but the bot could not tell the team: write to them in the tournament chat.</Alert>
      <Link to="/tournaments/$id" params={{ id: String(save.data.id) }} className="link">Open the tournament</Link>
    </div>
  )

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-4">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <Group title="The tournament">
              <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
              <div className="grid grid-cols-2 gap-3">
                <form.AppField name="startDate">{field => <field.TextField label="First day" type="date" />}</form.AppField>
                <form.Subscribe selector={state => state.values.startDate}>
                  {startDate => <form.AppField name="endDate">{field => <field.TextField label="Last day" type="date" optional from={startDate} fallback={startDate} />}</form.AppField>}
                </form.Subscribe>
              </div>
              <p className="text-sm text-muted-foreground">Two weekends? Add it twice, so each has its own players.</p>
              <form.AppField name="location">{field => <field.TextField label="City" />}</form.AppField>
              <form.AppField name="locationUrl">{field => <field.TextField label="Map link" optional />}</form.AppField>
            </Group>
            <Group title="Our application">
              <form.AppField name="applicantIds">{field => <field.MembersField label="In charge of applying" members={members} hint="Not in the list? They need to log in to the panel once." />}</form.AppField>
              <form.AppField name="applyBy">{field => <field.TextField label="Apply by" type="date" optional hint="Empty if not announced yet" />}</form.AppField>
              {!stored && <form.AppField name="withAnswers">{field => <field.CheckboxField label="Let the team answer in the tournament chat" hint="Unticked, the post there only announces it" />}</form.AppField>}
            </Group>
            {stored && stored.candidates.length > 0 && (
              <Group title="Our team">
                <form.AppField name="captainIds">{field => <field.MembersField label="Captains" members={stored.candidates} hint="Not in the list? They need to answer first, even if they can't join." />}</form.AppField>
              </Group>
            )}
          </div>
          <Group title="Details, if you know them already">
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
          </Group>
        </div>
        <form.SubmitButton>{stored ? 'Save' : 'Add the tournament'}</form.SubmitButton>
        <Refusal error={save.error} className="text-sm" />
      </form.Form>
    </form.AppForm>
  )
}
