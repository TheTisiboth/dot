import { useMutation } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { type ReactNode, useId, useState } from 'react'
import { MatchingChoice, matchingIn, noteIn } from '@/components/tournaments/myAnswer'
import { Button } from '@/components/ui/button'
import { INPUT, Labelled } from '@/components/ui/labelled'
import { errorText } from '@/errors'
import { Count, Headcount, MatchingCounts, type Tournament } from './tournamentSummary'

type Player = Tournament['players'][number]

function RemovePickup({ player: { id, name } }: { player: Player }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const remove = useMutation(orpc.removePickup.mutationOptions())
  return (
    <>
      <Button variant="ghost" size="sm" aria-label={`Remove ${name}`} disabled={remove.isPending} onClick={() => { remove.mutate({ playerId: id }) }}>Remove</Button>
      {remove.error && <span role="alert" className="text-red-700">{errorText(remove.error)}</span>}
    </>
  )
}

function Names({ players }: { players: Player[] }) {
  return (
    <ul>
      {players.map(player => (
        <li key={player.id} className="flex flex-wrap items-center gap-x-2">
          {player.mine ? `${player.name} (you)` : player.name}
          <span className="text-muted-foreground">{[player.note, player.addedBy && `added by ${player.addedBy}`].filter(Boolean).join(' · ')}</span>
          {player.addedBy && <RemovePickup player={player} />}
        </li>
      ))}
    </ul>
  )
}

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
      <h3 id={titleId}>{title}</h3>
      {children}
    </section>
  )
}

function AddPickup({ id, onDone }: { id: number; onDone: () => void }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const add = useMutation(orpc.addPickup.mutationOptions({ onSuccess: onDone }))
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        add.mutate({ id, name: String(form.get('name')), availability: form.get('maybe') === null ? 'in' : 'maybe', matching: matchingIn(form), note: noteIn(form) })
      }}
      className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3"
    >
      <p className="w-full font-medium">Add a player who is not on the panel. Teammates answer for themselves.</p>
      <Labelled label="Name">
        <input name="name" required maxLength={100} className={INPUT} />
      </Labelled>
      <MatchingChoice legend="Plays as" />
      <Labelled label="Note (optional)">
        <input name="note" maxLength={100} className={INPUT} />
      </Labelled>
      <label className="flex h-9 items-center gap-2">
        <input type="checkbox" name="maybe" />
        Not sure yet
      </label>
      <Button type="submit" size="sm" disabled={add.isPending}>Add</Button>
      <Button variant="ghost" size="sm" onClick={onDone}>Back</Button>
      {add.error && <p role="alert" className="w-full text-red-700">{errorText(add.error)}</p>}
    </form>
  )
}

/** Who joins and who may, by matching, as a line needs both; then who cannot, so that nobody asks them again. */
export function PlayerLists({ tournament: { id, players, headcount } }: { tournament: Tournament }) {
  const [adding, setAdding] = useState(false)
  const { fmp, mmp, out } = headcount
  // Counted but not listed: the API keeps the names from a guest
  if (players.length === 0 && fmp.in + fmp.maybe + mmp.in + mmp.maybe + out > 0) return (
    <div className="flex flex-col gap-2">
      <Headcount headcount={headcount} />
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
        {(['fmp', 'mmp'] as const).map(matching => {
          const maybe = who('maybe').filter(player => player.matching === matching)
          return (
            <Section key={matching} title={<MatchingCounts matching={matching} headcount={headcount} />}>
              <Names players={who('in').filter(player => player.matching === matching)} />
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
