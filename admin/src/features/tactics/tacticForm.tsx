import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { type z } from 'zod'
import { tacticSchema } from '#contract'
import { Column, Columns } from '@/components/ui/layout/columns'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { Refusal } from '@/components/ui/feedback/refusal'
import { SavedNotSent } from '@/components/ui/feedback/savedNotSent'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { MediaFields, useUpload } from './mediaFields'
import { type TacticDraft } from './tactic'
import { AboutFields, LinkFields, RoleFields } from './tacticFields'

/** The tactic edited. */
interface Stored { id: number; version: number }
/** An edit posts nothing. */
type Saved = ApiOutputs['updateTactic'] & Partial<ApiOutputs['addTactic']>

/** Saves a new tactic, or the change of the `stored` one, then opens it, unless its post failed. */
const useSave = (stored: Stored | undefined) => {
  const orpc = useOrpc()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async (details: z.output<typeof tacticSchema>): Promise<Saved> => stored
      ? await orpc.updateTactic.call({ id: stored.id, baseVersion: stored.version, details })
      : await orpc.addTactic.call(details),
    onSuccess: async ({ id, teamTold }) => { if (teamTold !== 'failed') await navigate({ to: '/tactics/$id', params: { id: String(id) } }) }
  })
}

/** Add a tactic, or edit the `stored` one. */
export function TacticForm({ draft, stored }: { draft: TacticDraft; stored?: Stored }) {
  const save = useSave(stored)
  const upload = useUpload()
  const form = useAppForm({
    defaultValues: draft,
    ...checkedBy(tacticSchema),
    onSubmit: async ({ value }) => { await save.mutateAsync(tacticSchema.parse(value)) }
  })

  if (save.data?.teamTold === 'failed') return (
    <SavedNotSent link={<Link to="/tactics/$id" params={{ id: String(save.data.id) }} className="link">Open the tactic</Link>}>post it in the tactic topic. It tries again each day.</SavedNotSent>
  )

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-4">
        <Columns widths="wideFirst">
          <Column>
            <AboutFields form={form} />
            <MediaFields form={form} uploading={upload.isPending} uploadError={upload.error} onUpload={upload.mutate} />
          </Column>
          <Column>
            <RoleFields form={form} />
            <LinkFields form={form} />
          </Column>
        </Columns>
        {!stored && <p className="text-sm text-muted-foreground">Once added, the bot posts it in the tactic topic, unless those posts are off in the settings.</p>}
        <form.SubmitButton waiting={upload.isPending}>{stored ? 'Save' : 'Add the tactic'}</form.SubmitButton>
        <Refusal error={save.error} />
      </form.Form>
    </form.AppForm>
  )
}
