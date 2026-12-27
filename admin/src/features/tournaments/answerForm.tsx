import { availabilitySchema } from '#contract'
import { checkedBy, useAppForm } from '@/components/ui/forms/form'
import { Panel } from '@/components/ui/layout/panel'
import { type ApiClient } from '@/lib/orpc'
import { AnswerChoices } from './answerChoices'
import { MATCHING_CHOICES } from './labels'
import { type Player } from './tournament'

type Answer = Parameters<ApiClient['setAvailability']>[0]
/** An answer being written: what I play as is not known yet on a first one. */
interface Draft { id: number; availability: Player['availability']; matching?: Player['matching']; note?: string | null }

/** Saved with Save, the note being typed included; but a first answer of Can't join, which needs nothing more, goes at once. */
export function AnswerForm({ name, draft, first, sending, onSend, onBack }: { name: string; draft: Draft; first: boolean; sending: boolean; onSend: (answer: Answer) => void; onBack: () => void }) {
  const form = useAppForm({
    defaultValues: draft,
    ...checkedBy(availabilitySchema),
    onSubmit: ({ value }) => { onSend(availabilitySchema.parse(value)) }
  })
  return (
    <form.AppForm>
      <form.Subscribe selector={state => state.values.availability}>
        {availability => (
          <>
            <AnswerChoices name={name} shown={availability} disabled={sending} onPick={picked => { if (first && picked === 'out') onSend({ id: draft.id, availability: picked }); else form.setFieldValue('availability', picked) }} />
            <Panel label="Your answer">
              <form.PanelForm action="Save" pending={sending} onBack={onBack}>
                {availability !== 'out' && <form.AppField name="matching">{field => <field.RadioField legend="You play as" labels={MATCHING_CHOICES} />}</form.AppField>}
                <form.AppField name="note">{field => <field.TextField label="Note" placeholder="only Sunday" optional />}</form.AppField>
              </form.PanelForm>
            </Panel>
          </>
        )}
      </form.Subscribe>
    </form.AppForm>
  )
}
