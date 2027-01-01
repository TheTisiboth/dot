import { Discs } from '@/components/ui/display/discs'
import { counted } from '@/lib/format'

const shareText = (count: number, needed: number): string => `${count} of ${counted(needed, 'player')} in`
const missingText = (count: number, needed: number): string => `${needed - count} more needed`
const enoughText = (count: number): string => `${counted(count, 'player')} in, enough to play`

/** How many players are in and whether that is enough, in words. */
export const playersText = (count: number, needed: number): string =>
  count >= needed ? enoughText(count) : `${shareText(count, needed)}, ${missingText(count, needed)}`

/** The same, with a disc per player needed as long as some are missing. */
export function PlayersIn({ count, needed }: { count: number; needed: number }) {
  if (count >= needed) return <p className="mt-3 text-lg font-bold">{enoughText(count)}</p>
  return (
    <div className="my-3">
      <p className="text-lg font-bold">{shareText(count, needed)}</p>
      <p className="mb-2">{missingText(count, needed)}</p>
      <Discs filled={count} total={needed} />
    </div>
  )
}
