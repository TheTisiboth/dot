import { revalidateLogic } from '@tanstack/react-form'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useNavigate, useRouteContext } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { tournamentSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { errorText } from '@/errors'
import { DIVISION_LABELS, FORMAT_LABELS, LEVEL_LABELS, SURFACE_LABELS } from '@/format'
import { type ApiClient } from '@/orpc'

type Details = Parameters<ApiClient['addTournament']>[0]
type Draft = Omit<Details, 'applicantId'> & { applicantId?: number }

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border p-4">
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}

/** Add a tournament, or edit the `stored` one. Its status is changed on its page, never here. */
export function TournamentForm({ draft, stored }: { draft: Draft; stored?: { id: number; version: number } }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const navigate = useNavigate()
  const { data: members } = useSuspenseQuery(orpc.tournamentMembers.queryOptions())
  const save = useMutation({
    mutationFn: async (details: Details) => stored ? await orpc.updateTournament.call({ id: stored.id, baseVersion: stored.version, details }) : await orpc.addTournament.call(details),
    onSuccess: async ({ id }) => { await navigate({ to: '/tournaments/$id', params: { id: String(id) } }) }
  })
  const form = useAppForm({
    defaultValues: draft,
    // Errors wait for the first Add or Save, then go as each field is fixed
    validationLogic: revalidateLogic(),
    validators: { onDynamic: tournamentSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync(tournamentSchema.parse(value)) }
  })

  return (
    <form.AppForm>
      <form.Form className="max-w-xl gap-3">
        <Group title="The tournament">
          <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
          <div className="grid grid-cols-2 gap-3">
            <form.AppField name="startDate">{field => <field.TextField label="First day" type="date" />}</form.AppField>
            <form.AppField name="endDate">{field => <field.TextField label="Last day" type="date" optional hint="Empty if it lasts one day" />}</form.AppField>
          </div>
          <p className="text-sm text-muted-foreground">Two weekends? Add it twice, so each has its own players.</p>
          <form.AppField name="location">{field => <field.TextField label="Place" />}</form.AppField>
        </Group>
        <Group title="Our application">
          <form.AppField name="applicantId">{field => <field.MemberField label="In charge of applying" members={members} />}</form.AppField>
          <form.AppField name="applyBy">{field => <field.TextField label="Apply by" type="date" optional hint="Empty if not announced yet" />}</form.AppField>
        </Group>
        <Group title="Details, if you know them already">
          <div className="grid grid-cols-2 gap-3">
            <form.AppField name="division">{field => <field.OptionalSelectField label="Division" labels={DIVISION_LABELS} />}</form.AppField>
            <form.AppField name="format">{field => <field.OptionalSelectField label="Players on the field" labels={FORMAT_LABELS} />}</form.AppField>
            <form.AppField name="surface">{field => <field.OptionalSelectField label="Surface" labels={SURFACE_LABELS} />}</form.AppField>
            <form.AppField name="level">{field => <field.OptionalSelectField label="Level" labels={LEVEL_LABELS} />}</form.AppField>
            <form.AppField name="teamFee">{field => <field.TextField label="Team fee" optional />}</form.AppField>
            <form.AppField name="playerFee">{field => <field.TextField label="Player fee" optional />}</form.AppField>
          </div>
          <form.AppField name="website">{field => <field.TextField label="Website" optional />}</form.AppField>
          <form.AppField name="telegramGroup">{field => <field.TextField label="Link to its Telegram group" optional />}</form.AppField>
          <form.AppField name="notes">{field => <field.TextField label="More info" optional multiline />}</form.AppField>
        </Group>
        <form.SubmitButton>{stored ? 'Save' : 'Add'}</form.SubmitButton>
        {save.error && <p role="alert" className="text-sm text-red-700">{errorText(save.error)}</p>}
      </form.Form>
    </form.AppForm>
  )
}
