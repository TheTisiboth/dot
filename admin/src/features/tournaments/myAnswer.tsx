import { revalidateLogic } from '@tanstack/react-form'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { availabilitySchema } from '#contract'
import { useAppForm } from '@/components/ui/form'
import { Refusal } from '@/components/ui/refusal'
import { Button } from '@/components/ui/button'
import { Panel, PanelButtons } from '@/components/ui/panel'
import { PillGroup } from '@/components/ui/pillGroup'
import { AVAILABILITY_LABELS, MATCHING_LABELS } from './labels'
import { type ApiClient, useOrpc } from '@/lib/orpc'
import { useOptimisticSave } from '@/lib/useOptimisticSave'
import { AvailabilityIcon, type Tournament } from './tournamentSummary'

type Player = Tournament['players'][number]
type Availability = Player['availability']
type Answer = Parameters<ApiClient['setAvailability']>[0]
/** An answer being written: what I play as is not known yet on a first one. */
interface Draft { id: number; availability: Availability; matching?: Player['matching']; note?: string | null }

export const ANSWERED: Record<Availability, string> = { in: 'You\'re in', maybe: 'You might join', out: 'You can\'t join' }
const AVAILABILITIES = Object.keys(AVAILABILITY_LABELS) as Availability[]

/** FMP or MMP, spelled out: not everyone knows them. */
export const MATCHING_CHOICES = { fmp: 'Female-matching (FMP)', mmp: 'Male-matching (MMP)' }

/** What I played as in the latest tournament I answered for. */
const myLastMatching = (tournaments: Tournament[]) => tournaments.flatMap(({ players }) => players).filter(({ mine, matching }) => mine && matching !== null).at(-1)?.matching

function Choices({ name, shown, disabled, onPick }: { name: string; shown: Availability | undefined; disabled: boolean; onPick: (availability: Availability) => void }) {
  return (
    <PillGroup role="group" aria-label={`Can you play ${name}?`} boxed>
      {AVAILABILITIES.map(availability => (
        <Button key={availability} size="sm" variant="choice" aria-pressed={shown === availability} disabled={disabled} onClick={() => { onPick(availability) }}>{AVAILABILITY_LABELS[availability]}</Button>
      ))}
    </PillGroup>
  )
}

/** Saved with Save, the note being typed included; but a first answer of Can't join, which needs nothing more, goes at once. */
function AnswerForm({ name, draft, first, sending, onSend, onBack }: { name: string; draft: Draft; first: boolean; sending: boolean; onSend: (answer: Answer) => void; onBack: () => void }) {
  const form = useAppForm({
    defaultValues: draft,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: availabilitySchema },
    onSubmit: ({ value }) => { onSend(availabilitySchema.parse(value)) }
  })
  return (
    <form.AppForm>
      <form.Subscribe selector={state => state.values.availability}>
        {availability => (
          <>
            <Choices name={name} shown={availability} disabled={sending} onPick={picked => { if (first && picked === 'out') onSend({ id: draft.id, availability: picked }); else form.setFieldValue('availability', picked) }} />
            <Panel label="Your answer">
              <form.Form className="contents">
                {availability !== 'out' && <form.AppField name="matching">{field => <field.RadioField legend="You play as" labels={MATCHING_CHOICES} />}</form.AppField>}
                <form.AppField name="note">{field => <field.TextField label="Note" placeholder="only Sunday" optional />}</form.AppField>
                <PanelButtons>
                  <Button type="submit" size="sm" disabled={sending}>Save</Button>
                  <Button variant="outline" size="sm" onClick={onBack}>Back</Button>
                </PanelButtons>
              </form.Form>
            </Panel>
          </>
        )}
      </form.Subscribe>
    </form.AppForm>
  )
}

/** My answer for a tournament: one tap, once the panel knows what I play as. `large` in a card of its own. */
export function MyAnswer({ tournament: { id, details: { name }, players }, large = false }: { tournament: Tournament; large?: boolean }) {
  const orpc = useOrpc()
  const { data: lastMatching } = useSuspenseQuery(orpc.tournaments.queryOptions({ select: myLastMatching }))
  /** The answer the form opens with, while it is open. */
  const [editing, setEditing] = useState<Availability>()
  /** The button that changes it takes the focus of the form or the choices it replaces. */
  const [closed, setClosed] = useState(false)
  const close = () => {
    setEditing(undefined)
    setClosed(true)
  }
  const answer = useMutation(orpc.setAvailability.mutationOptions({ onSuccess: close }))
  const mine = players.find(player => player.mine)
  const { shown: sent, pending: sending, save: send } = useOptimisticSave(mine?.availability, answer.mutateAsync, input => input.availability)
  const matching = mine?.matching ?? lastMatching

  const pick = (availability: Availability) => {
    if (availability === 'out') send({ id, availability, matching })
    else if (matching) send({ id, availability, matching })
    else setEditing(availability)
  }

  // Answered: one line, so that the card shows the tournament first
  if (mine && !editing) return (
    <p className="flex flex-wrap items-center gap-x-2">
      {large && <span className="w-full text-muted-foreground">Your answer</span>}
      <AvailabilityIcon availability={mine.availability} />
      <span className={large ? 'text-lg font-bold' : ''}>{[ANSWERED[mine.availability], mine.availability !== 'out' && mine.matching && `as ${MATCHING_LABELS[mine.matching]}`].filter(Boolean).join(' ')}</span>
      {mine.note && <span className={`text-muted-foreground ${large ? 'order-last w-full' : ''}`}>{mine.note}</span>}
      {mine.availability !== 'out' && !mine.matching && <strong>Do you play as female- or male-matching?</strong>}
      <button type="button" autoFocus={closed} className={`py-1 link ${large ? 'ml-auto' : ''}`} onClick={() => { setEditing(mine.availability) }}>{mine.availability !== 'out' && !mine.matching ? 'Answer' : 'Change'}</button>
    </p>
  )

  return (
    <div className="flex w-full flex-col items-start gap-2">
      <p className="font-medium">Can you play?</p>
      {editing
        ? <AnswerForm name={name} draft={{ id, availability: editing, matching, note: mine?.note }} first={!mine} sending={sending} onSend={send} onBack={close} />
        : <Choices name={name} shown={sent} disabled={sending} onPick={pick} />}
      <Refusal error={answer.error} />
    </div>
  )
}
