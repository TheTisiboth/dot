import { useMutation } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'
import { Pill } from '@/components/ui/display/pill'
import { Refusal } from '@/components/ui/feedback/refusal'
import { useOrpc } from '@/lib/orpc'
import { type Player } from './tournament'

function RemovePickup({ player: { id, name } }: { player: Player }) {
  const orpc = useOrpc()
  const remove = useMutation(orpc.removePickup.mutationOptions())
  return (
    <>
      <Button variant="danger" size="iconSm" aria-label={`Remove ${name}`} disabled={remove.isPending} onClick={() => { remove.mutate({ playerId: id }) }}><ActionIcon icon={X} label="Remove" /></Button>
      <Refusal error={remove.error} className="w-full" />
    </>
  )
}

function PlayerName({ player }: { player: Player }) {
  const { name, mine, captain, note, addedBy } = player
  return (
    <li className="flex min-h-9 break-inside-avoid flex-wrap items-center gap-x-2 py-1">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
        {mine ? `${name} (you)` : name}
        {captain && <Pill tone="warning">Captain</Pill>}
        <span className="w-full text-muted-foreground">{[note, addedBy && `added by ${addedBy}`].filter(Boolean).join(' · ')}</span>
      </div>
      {addedBy && <RemovePickup player={player} />}
    </li>
  )
}

/** The names of the players, captains first. */
export function PlayerNames({ players, className }: { players: Player[]; className?: string }) {
  const captainsFirst = [...players].sort((one, other) => Number(other.captain) - Number(one.captain))
  return <ul className={className}>{captainsFirst.map(player => <PlayerName key={player.id} player={player} />)}</ul>
}
