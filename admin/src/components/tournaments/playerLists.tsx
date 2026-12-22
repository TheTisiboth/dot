import { revalidateLogic } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { type ReactNode, useId, useState } from 'react'
import { pickupSchema } from '#contract'
import { useAppForm } from '@/components/form'
import { MATCHING_CHOICES } from '@/components/tournaments/myAnswer'
import { Refusal } from '@/components/ui/refusal'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Pill } from '@/components/ui/pill'
import { Count, Headcount, MatchingCounts, type Tournament, matchingsOf, playsAs } from './tournamentSummary'
import { useOrpc } from '@/orpc'

type Player = Tournament['players'][number]
/** A pickup being added: what they play as is picked in the form. */
interface Pickup { id: number; name: string; availability: 'in' | 'maybe'; matching?: Player['matching']; note?: string | null }

function RemovePickup({ player: { id, name } }: { player: Player }) {
  const orpc = useOrpc()
  const remove = useMutation(orpc.removePickup.mutationOptions())
  return (
    <>
      <Button variant="danger" size="xs" aria-label={`Remove ${name}`} disabled={remove.isPending} onClick={() => { remove.mutate({ playerId: id }) }}>Remove</Button>
      <Refusal error={remove.error} />
    </>
  )
}

/** Captains first. */
function Names({ players }: { players: Player[] }) {
  return (
    <ul>
      {[...players].sort((one, other) => Number(other.captain) - Number(one.captain)).map(player => (
        <li key={player.id} className="flex min-h-6 flex-wrap items-center gap-x-2">
          <div className="flex min-w-0 flex-1 flex-wrap gap-x-2">
            {player.mine ? `${player.name} (you)` : player.name}
            {player.captain && <Pill tone="warning">Captain</Pill>}
            <span className="text-muted-foreground">{[player.note, player.addedBy && `added by ${player.addedBy}`].filter(Boolean).join(' · ')}</span>
          </div>
          {player.addedBy && <RemovePickup player={player} />}
        </li>
      ))}
    </ul>
  )
}

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  const titleId = useId()
  return (
    <Card aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 id={titleId}>{title}</h3>
      {children}
    </Card>
  )
}

function AddPickup({ id, onDone }: { id: number; onDone: () => void }) {
  const orpc = useOrpc()
  const add = useMutation(orpc.addPickup.mutationOptions({ onSuccess: onDone }))
  const draft: Pickup = { id, name: '', availability: 'in' }
  const form = useAppForm({
    defaultValues: draft,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: pickupSchema },
    onSubmit: async ({ value }) => { await add.mutateAsync(pickupSchema.parse(value)) }
  })
  return (
    <form.AppForm>
      <form.Form className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3">
        <p className="w-full font-medium">Add a player who is not on the panel. Teammates answer for themselves.</p>
        <form.AppField name="name">{field => <field.TextField label="Name" />}</form.AppField>
        <form.AppField name="matching">{field => <field.RadioField legend="Plays as" labels={MATCHING_CHOICES} />}</form.AppField>
        <form.AppField name="note">{field => <field.TextField label="Note" optional />}</form.AppField>
        <form.Field name="availability">
          {field => (
            <label className="flex h-9 items-center gap-2">
              <Checkbox checked={field.state.value === 'maybe'} onChange={event => { field.handleChange(event.target.checked ? 'maybe' : 'in') }} />
              Not sure yet
            </label>
          )}
        </form.Field>
        <Button type="submit" size="sm" disabled={add.isPending}>Add</Button>
        <Button variant="ghost" size="sm" onClick={onDone}>Back</Button>
        <Refusal error={add.error} className="w-full" />
      </form.Form>
    </form.AppForm>
  )
}

/** Who joins and who may, by matching, as a line needs both; then who cannot, so that nobody asks them again. */
export function PlayerLists({ tournament: { id, players, headcount } }: { tournament: Tournament }) {
  const [adding, setAdding] = useState(false)
  const { fmp, mmp, unset, out } = headcount
  // Counted but not listed: the API keeps the names from a guest
  if (players.length === 0 && fmp.in + fmp.maybe + mmp.in + mmp.maybe + unset.in + unset.maybe + out > 0) return (
    <div className="flex flex-col gap-2">
      <Headcount headcount={headcount} players={players} />
      <p className="text-muted-foreground">Only the team sees who the players are.</p>
    </div>
  )
  const who = (availability: Player['availability']) => players.filter(player => player.availability === availability)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Players</h2>
        {!adding && <Button size="sm" onClick={() => { setAdding(true) }}>Add a pickup</Button>}
      </div>
      {adding && <AddPickup id={id} onDone={() => { setAdding(false) }} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {matchingsOf(headcount).map(matching => {
          const maybe = who('maybe').filter(playsAs(matching))
          return (
            <Section key={matching} title={<MatchingCounts matching={matching} headcount={headcount} />}>
              <Names players={who('in').filter(playsAs(matching))} />
              {maybe.length > 0 && (
                <div className="border-t border-border pt-2">
                  <h4 className="font-medium">Maybe</h4>
                  <Names players={maybe} />
                </div>
              )}
            </Section>
          )
        })}
      </div>
      {out > 0 && (
        <Section title={(
          <>
            <strong>Can&apos;t join</strong>
            {' '}
            <Count availability="out" count={out} />
          </>
        )}
        >
          <Names players={who('out')} />
        </Section>
      )}
    </div>
  )
}
