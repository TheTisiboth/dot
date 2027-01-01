/** A disc for each of the `total` needed: yellow for the `filled` ones, only an outline for those still missing. Only drawn: the text next to it says the numbers. */
export function Discs({ filled, total }: { filled: number; total: number }) {
  return (
    <div aria-hidden className="flex flex-wrap gap-0.5 sm:gap-1.5">
      {Array.from({ length: total }, (_, index) => index + 1).map(place => (
        <svg key={place} viewBox="0 0 32 32" className="size-5 fill-none stroke-ink sm:size-8" strokeWidth={2.5}>
          {place <= filled
            ? (
                <>
                  <circle cx="16" cy="16" r="14" className="fill-tram" />
                  <circle cx="16" cy="16" r="8.5" strokeWidth={1.5} />
                </>
              )
            : <circle cx="16" cy="16" r="13.5" className="stroke-muted-foreground" strokeDasharray="4.6 3.9" />}
        </svg>
      ))}
    </div>
  )
}
