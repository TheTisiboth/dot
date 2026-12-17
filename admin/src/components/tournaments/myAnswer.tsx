import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { INPUT, Labelled } from '@/components/ui/labelled'
import { PillGroup } from '@/components/ui/pillGroup'
import { errorText } from '@/errors'
import { AVAILABILITY_LABELS, MATCHING_LABELS } from '@/format'
import { AvailabilityIcon, type Tournament } from './tournamentSummary'

type Player = Tournament['players'][number]
type Availability = Player['availability']
type Matching = NonNullable<Player['matching']>

const ANSWERED: Record<Availability, string> = { in: 'You\'re in', maybe: 'You may join', out: 'You can\'t join' }
const AVAILABILITIES = Object.keys(AVAILABILITY_LABELS) as Availability[]

/** What I played as in the latest tournament I answered for. */
const myLastMatching = (tournaments: Tournament[]) => tournaments.flatMap(({ players }) => players).filter(({ mine, matching }) => mine && matching !== null).at(-1)?.matching

/** FMP or MMP, spelled out: not everyone knows them. */
export function MatchingChoice({ legend, picked }: { legend: string; picked?: Matching }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend>{legend}</legend>
      {([['fmp', 'Female-matching (FMP)'], ['mmp', 'Male-matching (MMP)']] as const).map(([matching, label]) => (
        <label key={matching} className="flex items-center gap-2">
          <input type="radio" name="matching" value={matching} required defaultChecked={picked === matching} />
          {label}
        </label>
      ))}
    </fieldset>
  )
}

/** The library boundary: a form's data is untyped, its radios hold only these two. */
export const matchingIn = (form: FormData) => form.get('matching') as Matching
export const noteIn = (form: FormData) => String(form.get('note') ?? '')

/** My answer for a tournament: one tap, once the panel knows what I play as. */
export function MyAnswer({ tournament: { id, details: { name }, players } }: { tournament: Tournament }) {
  const { orpc } = useRouteContext({ from: '__root__' })
  const { data: lastMatching } = useSuspenseQuery(orpc.tournaments.queryOptions({ select: myLastMatching }))
  const [editing, setEditing] = useState<Availability>()
  const answer = useMutation(orpc.setAvailability.mutationOptions({ onSuccess: () => { setEditing(undefined) } }))
  const mine = players.find(player => player.mine)
  const matching = mine?.matching ?? lastMatching
  // Shown at once, before the server says so
  const shown = editing ?? (answer.isPending ? answer.variables.availability : mine?.availability)

  const pick = (availability: Availability) => {
    // Changing an answer: Save sends it, with the note being typed
    if (mine && editing) setEditing(availability)
    else if (availability === 'out') answer.mutate({ id, availability, matching })
    else if (matching) answer.mutate({ id, availability, matching })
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
      <PillGroup role="group" aria-label={`Can you play ${name}?`} className="rounded-full bg-muted p-1">
        {AVAILABILITIES.map(availability => (
          <Button key={availability} size="sm" variant="choice" aria-pressed={shown === availability} disabled={answer.isPending} onClick={() => { pick(availability) }}>{AVAILABILITY_LABELS[availability]}</Button>
        ))}
      </PillGroup>
      {editing && (
        <form
          onSubmit={event => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            answer.mutate(editing === 'out' ? { id, availability: editing, matching, note: noteIn(form) } : { id, availability: editing, matching: matchingIn(form), note: noteIn(form) })
          }}
          className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3"
        >
          {editing !== 'out' && <MatchingChoice legend="You play as" picked={matching ?? undefined} />}
          <Labelled label="Note (optional)">
            <input name="note" maxLength={100} placeholder="only Sunday" defaultValue={mine?.note ?? ''} className={INPUT} />
          </Labelled>
          <Button type="submit" size="sm" disabled={answer.isPending}>Save</Button>
          <Button variant="ghost" size="sm" onClick={() => { setEditing(undefined) }}>Back</Button>
        </form>
      )}
      {answer.error && <p role="alert" className="text-red-700">{errorText(answer.error)}</p>}
    </div>
  )
}
