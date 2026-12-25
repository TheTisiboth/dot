import { revalidateLogic } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { pickupSchema } from '#contract'
import { useAppForm } from '@/components/ui/form'
import { MATCHING_CHOICES } from '@/components/tournaments/myAnswer'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Refusal } from '@/components/ui/refusal'
import { Button } from '@/components/ui/button'
import { Card, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Panel, PanelButtons } from '@/components/ui/panel'
import { Pill } from '@/components/ui/pill'
import { SectionTitle } from '@/components/ui/sectionTitle'
import { Tooltip } from '@/components/ui/tooltip'
import { MATCHING_LABELS } from '@/format'
import { useOrpc } from '@/orpc'
import { AVAILABILITY_TONES, AvailabilityIcon, Headcount, type Tournament, matchingsOf, playsAs } from './tournamentSummary'

type Player = Tournament['players'][number]
type Matching = keyof typeof MATCHING_LABELS
/** A pickup being added: what they play as is picked in the form. */
interface Pickup { id: number; name: string; availability: 'in' | 'maybe'; matching?: Player['matching']; note?: string | null }

function RemovePickup({ player: { id, name } }: { player: Player }) {
  const orpc = useOrpc()
  const remove = useMutation(orpc.removePickup.mutationOptions())
  return (
    <>
      <Button variant="danger" size="iconSm" aria-label={`Remove ${name}`} disabled={remove.isPending} onClick={() => { remove.mutate({ playerId: id }) }}><ActionIcon action="remove" /></Button>
      <Refusal error={remove.error} className="w-full" />
    </>
  )
}

/** Captains first. */
function Names({ players, className }: { players: Player[]; className?: string }) {
  return (
    <ul className={className}>
      {[...players].sort((one, other) => Number(other.captain) - Number(one.captain)).map(player => (
        <li key={player.id} className="flex min-h-9 break-inside-avoid flex-wrap items-center gap-x-2 py-1">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
            {player.mine ? `${player.name} (you)` : player.name}
            {player.captain && <Pill tone="warning">Captain</Pill>}
            <span className="w-full text-muted-foreground">{[player.note, player.addedBy && `added by ${player.addedBy}`].filter(Boolean).join(' · ')}</span>
          </div>
          {player.addedBy && <RemovePickup player={player} />}
        </li>
      ))}
    </ul>
  )
}

const TITLES = { in: 'In', maybe: 'Maybe', out: 'Can\'t join' }

function Section({ availability, count, className, children }: { availability: Player['availability']; count: number; className?: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <Card tone={AVAILABILITY_TONES[availability]} aria-labelledby={titleId} className={className}>
      <CardTitle as="h3" id={titleId}>
        <AvailabilityIcon availability={availability} />
        {TITLES[availability]}
        {' '}
        <span className="ml-auto">{count}</span>
      </CardTitle>
      {children}
    </Card>
  )
}

const MATCHING_MEANINGS = { fmp: 'Female-matching player', mmp: 'Male-matching player' }

/** FMP or MMP, spelled out in its tooltip and for screen readers; focusable: a tap shows the tooltip. */
function MatchingName({ matching }: { matching: Matching }) {
  if (matching === 'unset') return MATCHING_LABELS.unset
  return (
    <span role="img" tabIndex={0} aria-label={`${MATCHING_LABELS[matching]}, ${MATCHING_MEANINGS[matching]}`} className="group relative inline-flex underline decoration-dotted underline-offset-4">
      {MATCHING_LABELS[matching]}
      <Tooltip>{MATCHING_MEANINGS[matching]}</Tooltip>
    </span>
  )
}

const Nobody = () => <p className="py-1.5 text-muted-foreground">Nobody yet</p>

function MatchingGroup({ matching, players, className }: { matching: Matching; players: Player[]; className?: string }) {
  const titleId = useId()
  return (
    <div role="group" aria-labelledby={titleId} className={className}>
      <h4 id={titleId} className="mb-1 border-b border-foreground/15 pb-1 font-semibold">
        <MatchingName matching={matching} />
        {` · ${players.length}`}
      </h4>
      {players.length > 0 ? <Names players={players} /> : <Nobody />}
    </div>
  )
}

/** Side by side, as a line needs both; who did not say goes under the first. */
const IN_PLACES: Record<Matching, string> = { fmp: '', mmp: 'sm:col-start-2 sm:row-span-2 sm:row-start-1', unset: 'sm:col-start-1' }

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
      <Panel label="Add a pickup">
        <form.Form className="contents">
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
          <PanelButtons>
            <Button type="submit" size="sm" disabled={add.isPending}>Add the player</Button>
            <Button variant="outline" size="sm" onClick={onDone}>Back</Button>
          </PanelButtons>
          <Refusal error={add.error} className="w-full" />
        </form.Form>
      </Panel>
    </form.AppForm>
  )
}

/** Who joins, then who may, by matching; then who cannot, so that nobody asks them again. */
export function PlayerLists({ tournament: { id, players, headcount } }: { tournament: Tournament }) {
  const [adding, setAdding] = useState(false)
  const { fmp, mmp, unset, out } = headcount
  // Counted but not listed: the API keeps the names from a guest
  if (players.length === 0 && fmp.in + fmp.maybe + mmp.in + mmp.maybe + unset.in + unset.maybe + out > 0) return (
    <div className="flex flex-col gap-3">
      <SectionTitle>Players</SectionTitle>
      <Card className="flex flex-col gap-2">
        <Headcount headcount={headcount} players={players} />
        <p className="text-muted-foreground">Only the team sees who the players are.</p>
      </Card>
    </div>
  )
  const who = (availability: Player['availability']) => players.filter(player => player.availability === availability)
  const groupsOf = (group: Player[]) => matchingsOf(headcount).map(matching => ({ matching, players: group.filter(playsAs(matching)) }))
  const joining = who('in')
  const maybe = who('maybe')
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle>Players</SectionTitle>
        <Button size="sm" aria-expanded={adding} onClick={() => { setAdding(!adding) }}>
          <Plus aria-hidden className="size-4" />
          Add a pickup
        </Button>
      </div>
      {adding && <AddPickup id={id} onDone={() => { setAdding(false) }} />}
      <div className="grid gap-4 lg:grid-cols-3">
        <Section availability="in" count={joining.length} className={maybe.length > 0 ? 'lg:col-span-2' : 'lg:col-span-3'}>
          {joining.length === 0
            ? <Nobody />
            : (
                <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 sm:grid-rows-[auto_1fr]">
                  {groupsOf(joining).filter(({ matching, players: group }) => matching !== 'unset' || group.length > 0).map(group => <MatchingGroup key={group.matching} {...group} className={IN_PLACES[group.matching]} />)}
                </div>
              )}
        </Section>
        {maybe.length > 0 && (
          <Section availability="maybe" count={maybe.length}>
            <div className="flex flex-col gap-3">
              {groupsOf(maybe).filter(({ players: group }) => group.length > 0).map(group => <MatchingGroup key={group.matching} {...group} />)}
            </div>
          </Section>
        )}
        {out > 0 && (
          <Section availability="out" count={out} className="lg:col-span-3">
            <Names players={who('out')} className="gap-x-8 sm:columns-2 lg:columns-3" />
          </Section>
        )}
      </div>
    </div>
  )
}
