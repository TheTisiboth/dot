const LINE = { strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** The club's Dackel, longer the closer `share` is to 1, where it reaches the disc. Only drawn: the text next to it says the numbers. */
export function DackelBar({ share }: { share: number }) {
  return (
    <div aria-hidden className="flex w-full max-w-md items-start">
      <svg viewBox="0 0 44 62" className="h-15.5 w-11 shrink-0 fill-field stroke-ink" {...LINE}>
        <path d="M44 21.5C32 21.5 26 19 20 13 14 7 6 3 4 6 2 10 10 22 18 27 16 36 18 48 20 57 21 61 29 61 30 57L33 40.5H44" />
      </svg>
      <div className="mt-5 h-5.5 border-y-3 border-ink bg-field motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-settle" style={{ width: `calc((100% - 11.5rem) * ${Math.min(share, 1)})` }} />
      <svg viewBox="0 0 100 62" className="h-15.5 w-25 shrink-0 fill-field stroke-ink" {...LINE}>
        <path d="M0 21.5C14 21.5 20 15 28 9 36 3 46 5 52 11 64 19 78 25 92 31 98 34 95 40 88 40H58C52 40 50 40.5 46 40.5L44 57C43 61 36 61 35 57L32 40.5H0" />
        <path d="M34 9C44 9 48 21 44 33 41 40 34 39 32 31 30 21 29 13 34 9Z" />
        <circle cx="58" cy="21" r="1.5" className="fill-ink" />
        <circle cx="92" cy="34" r="2.5" className="fill-ink" />
      </svg>
      <svg viewBox="0 0 44 22" className="mt-5 ml-auto h-5 w-10 shrink-0 fill-tram stroke-ink" {...LINE}>
        <path d="M2 12C4 4 14 2 22 2S40 4 42 12C42 18 34 20 22 20S2 18 2 12Z" />
        <path d="M8 11C14 7 30 7 36 11" fill="none" />
      </svg>
    </div>
  )
}
