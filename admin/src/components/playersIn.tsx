/** How many players are in and whether that is enough, in words. */
export const playersText = (count: number, needed: number): string => {
  const players = `${count} ${count === 1 ? 'player' : 'players'} in`
  return count >= needed ? `${players}, enough (${needed} needed)` : `${players}, ${needed - count} more needed (of ${needed})`
}

/** The same under a bar, full once there are enough. */
export function PlayersIn({ count, needed }: { count: number; needed: number }) {
  return (
    <div>
      <div aria-hidden className="my-1 h-2 max-w-60 overflow-hidden rounded-full bg-border">
        <div className="h-full" style={{ width: `${Math.min(count / needed, 1) * 100}%`, background: count >= needed ? 'var(--chart-held)' : 'var(--chart-low)' }} />
      </div>
      <p>{playersText(count, needed)}</p>
    </div>
  )
}
