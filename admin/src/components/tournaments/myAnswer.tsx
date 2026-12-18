import { revalidateLogic } from '@tanstack/react-form'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useOptimistic, useState, useTransition } from 'react'
import { availabilitySchema } from '#contract'
import { useAppForm } from '@/components/form'
import { Button } from '@/components/ui/button'
import { PillGroup } from '@/components/ui/pillGroup'
import { errorText } from '@/errors'
import { AVAILABILITY_LABELS, MATCHING_LABELS } from '@/format'
import { type ApiClient, useOrpc } from '@/orpc'
import { AvailabilityIcon, type Tournament } from './tournamentSummary'

type Player = Tournament['players'][number]
type Availability = Player['availability']
type Answer = Parameters<ApiClient['setAvailability']>[0]
/** An answer being written: what I play as is not known yet on a first one. */
interface Draft { id: number; availability: Availability; matching?: Player['matching']; note?: string | null }

const ANSWERED: Record<Availability, string> = { in: 'You\'re in', maybe: 'You may join', out: 'You can\'t join' }
const AVAILABILITIES = Object.keys(AVAILABILITY_LABELS) as Availability[]

/** FMP or MMP, spelled out: not everyone knows them. */
export const MATCHING_CHOICES = { fmp: 'Female-matching (FMP)', mmp: 'Male-matching (MMP)' }

/** What I played as in the latest tournament I answered for. */
const myLastMatching = (tournaments: Tournament[]) => tournaments.flatMap(({ players }) => players).filter(({ mine, matching }) => mine && matching !== null).at(-1)?.matching

function Choices({ name, shown, disabled, onPick }: { name: string; shown: Availability | undefined; disabled: boolean; onPick: (availability: Availability) => void }) {
  return (
    <PillGroup role="group" aria-label={`Can you play ${name}?`} className="rounded-full bg-muted p-1">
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
            <form.Form className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3">
              {availability !== 'out' && <form.AppField name="matching">{field => <field.RadioField legend="You play as" labels={MATCHING_CHOICES} />}</form.AppField>}
              <form.AppField name="note">{field => <field.TextField label="Note" placeholder="only Sunday" optional />}</form.AppField>
              <Button type="submit" size="sm" disabled={sending}>Save</Button>
              <Button variant="ghost" size="sm" onClick={onBack}>Back</Button>
            </form.Form>
          </>
        )}
      </form.Subscribe>
    </form.AppForm>
  )
}

/** My answer for a tournament: one tap, once the panel knows what I play as. */
export function MyAnswer({ tournament: { id, details: { name }, players } }: { tournament: Tournament }) {
  const orpc = useOrpc()
  const { data: lastMatching } = useSuspenseQuery(orpc.tournaments.queryOptions({ select: myLastMatching }))
  /** The answer the form opens with, while it is open. */
  const [editing, setEditing] = useState<Availability>()
  const answer = useMutation(orpc.setAvailability.mutationOptions({ onSuccess: () => { setEditing(undefined) } }))
  const [sending, startTransition] = useTransition()
  const mine = players.find(player => player.mine)
  // Shown at once, before the server says so
  const [sent, setSent] = useOptimistic(mine?.availability)
  const matching = mine?.matching ?? lastMatching

  const send = (input: Answer) => {
    startTransition(async () => {
      setSent(input.availability)
      // Refused: the mutation's error, shown below, says why
      await answer.mutateAsync(input).catch(() => undefined)
    })
  }
  const pick = (availability: Availability) => {
    if (availability === 'out') send({ id, availability, matching })
    else if (matching) send({ id, availability, matching })
    else setEditing(availability)
  }

  // Answered: one line, so that the card shows the tournament first
  if (mine && !editing) return (
    <p className="flex flex-wrap items-center gap-x-2">
      <AvailabilityIcon availability={mine.availability} />
      {[ANSWERED[mine.availability], mine.availability !== 'out' && mine.matching && `as ${MATCHING_LABELS[mine.matching]}`].filter(Boolean).join(' ')}
      {mine.note && <span className="text-muted-foreground">{mine.note}</span>}
      <button type="button" className="py-1 underline hover:no-underline" onClick={() => { setEditing(mine.availability) }}>Change</button>
    </p>
  )

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="font-medium">Can you play?</p>
      {editing
        ? <AnswerForm name={name} draft={{ id, availability: editing, matching, note: mine?.note }} first={!mine} sending={sending} onSend={send} onBack={() => { setEditing(undefined) }} />
        : <Choices name={name} shown={sent} disabled={sending} onPick={pick} />}
      {answer.error && <p role="alert" className="text-red-700">{errorText(answer.error)}</p>}
    </div>
  )
}
