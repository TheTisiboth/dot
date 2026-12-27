import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { tournamentSchema } from '#contract'
import { Column, Columns } from '@/components/ui/layout/columns'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { FieldGroup } from '@/components/ui/forms/fieldGroup'
import { Refusal } from '@/components/ui/feedback/refusal'
import { SavedNotSent } from '@/components/ui/feedback/savedNotSent'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { ApplicationFields, DetailFields, EventFields, type TournamentDraft } from './tournamentFields'

/** The tournament edited: its captains are some of `candidates`. */
interface Stored { id: number; version: number; candidates: Array<{ id: number; name: string }> }
/** An edit posts nothing. */
type Saved = Pick<ApiOutputs['addTournament'], 'id'> & Partial<ApiOutputs['addTournament']>

/** Saves a new tournament, or the change of the `stored` one, then opens it, unless the team was not told. */
const useSave = (stored: Stored | undefined) => {
  const orpc = useOrpc()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async (draft: TournamentDraft): Promise<Saved> => {
      const details = tournamentSchema.parse(draft)
      return stored
        ? await orpc.updateTournament.call({ id: stored.id, baseVersion: stored.version, details, captainIds: draft.captainIds })
        : await orpc.addTournament.call({ details, withAnswers: draft.withAnswers === true })
    },
    onSuccess: async ({ id, teamTold }) => { if (teamTold !== 'failed') await navigate({ to: '/tournaments/$id', params: { id: String(id) } }) }
  })
}

/** Add a tournament, or edit the `stored` one. Its status is changed on its page, never here. */
export function TournamentForm({ draft, stored }: { draft: TournamentDraft; stored?: Stored }) {
  const { data: members } = useSuspenseQuery(useOrpc().tournamentMembers.queryOptions())
  const save = useSave(stored)
  const form = useAppForm({
    defaultValues: draft,
    ...checkedBy(tournamentSchema),
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })

  if (save.data?.teamTold === 'failed') return (
    <SavedNotSent link={<Link to="/tournaments/$id" params={{ id: String(save.data.id) }} className="link">Open the tournament</Link>}>tell the team: write to them in the tournament chat.</SavedNotSent>
  )

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-4">
        <Columns>
          <Column>
            <EventFields form={form} />
            <ApplicationFields form={form} adding={!stored} members={members} />
            {stored && stored.candidates.length > 0 && (
              <FieldGroup title="Our team">
                <form.AppField name="captainIds">{field => <field.MembersField label="Captains" members={stored.candidates} hint="Not in the list? They need to answer first, even if they can't join." />}</form.AppField>
              </FieldGroup>
            )}
          </Column>
          <DetailFields form={form} />
        </Columns>
        <form.SubmitButton>{stored ? 'Save' : 'Add the tournament'}</form.SubmitButton>
        <Refusal error={save.error} className="text-sm" />
      </form.Form>
    </form.AppForm>
  )
}
