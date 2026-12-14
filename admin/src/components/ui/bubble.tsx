/** Pops up, then fades by itself; a new `key` says it again. */
export function Bubble({ text, className }: { text: string; className: string }) {
  return (
    <span className={`pointer-events-none absolute z-20 animate-say rounded-full bg-card px-3 py-1 text-sm font-semibold whitespace-nowrap text-foreground shadow-lg motion-safe:transition-[scale] motion-safe:starting:scale-50 ${className}`}>
      {text}
    </span>
  )
}
