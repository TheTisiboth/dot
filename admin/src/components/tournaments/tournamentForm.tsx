import { revalidateLogic } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { useNavigate, useRouteContext } from '@tanstack/react-router'
import { tournamentSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { errorText } from '@/errors'
import { DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, SURFACE_LABELS } from '@/format'
import { type ApiClient } from '@/orpc'

type Draft = Parameters<ApiClient['addTournament']>[0]

/** Add a tournament, or edit the `stored` one. Its status is changed on its page, never here. */
export function TournamentForm({ draft, stored }: { draft: Draft; stored?: { id: number; version: number } }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const navigate = useNavigate()
  const save = useMutation({
    mutationFn: async (details: Draft) => stored ? await orpc.updateTournament.call({ id: stored.id, baseVersion: stored.version, details }) : await orpc.addTournament.call(details),
    onSuccess: async ({ id }) => { await navigate({ to: '/tournaments/$id', params: { id: String(id) } }) }
  })
  const form = useAppForm({
    defaultValues: draft,
    // Errors wait for the first Add or Save, then go as each field is fixed
    validationLogic: revalidateLogic(),
    validators: { onDynamic: tournamentSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync(value) }
  })

  return (
    <form.AppForm>
      <form.Form className="max-w-xl gap-3">
        <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
        <div className="flex flex-wrap gap-3">
          <form.AppField
            name="startDate"
            listeners={{ onChange: ({ value }) => { if (form.getFieldValue('endDate') < value) form.setFieldValue('endDate', value) } }}
          >
            {field => <field.TextField label="First day" type="date" />}
          </form.AppField>
          <form.AppField name="endDate">{field => <field.TextField label="Last day" type="date" />}</form.AppField>
        </div>
        <p className="text-sm text-muted-foreground">Two weekends? Add it twice, so each has its own players.</p>
        <form.AppField name="location">{field => <field.TextField label="Place" />}</form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="division">{field => <field.OptionalSelectField label="Division" labels={DIVISION_LABELS} />}</form.AppField>
          <form.AppField name="format">{field => <field.OptionalSelectField label="Players on the field" labels={FORMAT_LABELS} />}</form.AppField>
          <form.AppField name="surface">{field => <field.OptionalSelectField label="Surface" labels={SURFACE_LABELS} />}</form.AppField>
          <form.AppField name="level">{field => <field.OptionalSelectField label="Level" labels={LEVEL_LABELS} />}</form.AppField>
          <form.AppField name="teamFee">{field => <field.TextField label="Team fee" optional />}</form.AppField>
          <form.AppField name="playerFee">{field => <field.TextField label="Fee per player" optional />}</form.AppField>
          <form.AppField name="applyBy">{field => <field.TextField label="Apply by" type="date" optional />}</form.AppField>
          <form.AppField name="applicant">{field => <field.TextField label="Who applies" optional />}</form.AppField>
        </div>
        <form.AppField name="website">{field => <field.TextField label="Website" optional />}</form.AppField>
        <form.AppField name="telegramGroup">{field => <field.TextField label="Link to its Telegram group" optional />}</form.AppField>
        <form.AppField name="notes">{field => <field.TextField label="More info" optional multiline />}</form.AppField>
        <form.SubmitButton>{stored ? 'Save' : 'Add'}</form.SubmitButton>
        {save.error && <p role="alert" className="text-sm text-red-700">{errorText(save.error)}</p>}
      </form.Form>
    </form.AppForm>
  )
}
