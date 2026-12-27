import { useMutation } from '@tanstack/react-query'
import { pickupSchema } from '#contract'
import { Checkbox } from '@/components/ui/forms/checkbox'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { Panel } from '@/components/ui/layout/panel'
import { useOrpc } from '@/lib/orpc'
import { MATCHING_CHOICES } from './labels'
import { type Player } from './tournament'

/** A pickup being added: what they play as is picked in the form. */
interface Pickup { id: number; name: string; availability: 'in' | 'maybe'; matching?: Player['matching']; note?: string | null }

/** Adds a player to the tournament `id` who cannot answer for themselves. */
export function AddPickup({ id, onDone }: { id: number; onDone: () => void }) {
  const orpc = useOrpc()
  const add = useMutation(orpc.addPickup.mutationOptions({ onSuccess: onDone }))
  const draft: Pickup = { id, name: '', availability: 'in' }
  const form = useAppForm({
    defaultValues: draft,
    ...checkedBy(pickupSchema),
    onSubmit: async ({ value }) => { await add.mutateAsync(pickupSchema.parse(value)) }
  })
  return (
    <form.AppForm>
      <Panel label="Add a pickup">
        <form.PanelForm action="Add the player" pending={add.isPending} error={add.error} onBack={onDone}>
          <p className="w-full font-medium">Add a player who is not on the panel. Teammates answer for themselves.</p>
          <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
          <form.AppField name="matching">{field => <field.RadioField legend="Plays as" labels={MATCHING_CHOICES} />}</form.AppField>
          <form.AppField name="note">{field => <field.TextField label="Note" optional />}</form.AppField>
          <form.Field name="availability">
            {field => (
              <label className="mt-7 flex h-10 items-center gap-2">
                <Checkbox checked={field.state.value === 'maybe'} onChange={event => { field.handleChange(event.target.checked ? 'maybe' : 'in') }} />
                Not sure yet
              </label>
            )}
          </form.Field>
        </form.PanelForm>
      </Panel>
    </form.AppForm>
  )
}
