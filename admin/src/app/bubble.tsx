/** Pops up, then fades by itself; a new `key` says it again. */
export function Bubble({ text, className }: { text: string; className: string }) {
  return (
    <span className={`pointer-events-none absolute z-20 animate-say paper rounded-bubble border-2 border-ink bg-card px-4 py-1 font-ink text-xl whitespace-nowrap motion-safe:transition-[scale] motion-safe:starting:scale-50 ${className}`}>
      {text}
    </span>
  )
}
