import { DackelBar } from '@/components/ui/display/dackelBar'
import { counted } from '@/lib/format'

/** How many players are in and whether that is enough, in words. */
export const playersText = (count: number, needed: number): string => {
  const players = `${counted(count, 'player')} in`
  return count >= needed ? `${players}, enough (${needed} needed)` : `${players}, ${needed - count} more needed (of ${needed})`
}

/** The same under the Dackel, who reaches the disc once there are enough. */
export function PlayersIn({ count, needed }: { count: number; needed: number }) {
  return (
    <div className="mt-3">
      <DackelBar share={count / needed} />
      <p className="mt-1 text-base font-semibold">{playersText(count, needed)}</p>
    </div>
  )
}
