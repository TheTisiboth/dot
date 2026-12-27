import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactElement, useRef, useState } from 'react'
import { Button } from '@/components/ui/actions/button'

// How many show at once: three on a phone, four from there on
const FIT_PHONE = 3
const FIT = 4
// A row at its end may stop a few pixels short: its padding, a zoomed page
const END_SLACK_PX = 8

/** A row of `li`s that scrolls sideways, by its arrows or a swipe. Without arrows where all of them fit. */
export function Carousel({ label, children }: { label: string; children: ReactElement[] }) {
  const rowRef = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: false })
  const turn = (pages: 1 | -1) => { if (rowRef.current) rowRef.current.scrollLeft += pages * rowRef.current.clientWidth }
  const arrowClass = `shrink-0 ${children.length <= FIT ? 'sm:hidden' : ''}`
  const withArrows = children.length > FIT_PHONE
  return (
    <div className="flex items-center gap-1">
      {withArrows && <Button variant="outline" size="icon" aria-label="Previous" disabled={ends.start} className={arrowClass} onClick={() => { turn(-1) }}><ChevronLeft aria-hidden className="size-4" /></Button>}
      <ul
        ref={rowRef}
        aria-label={label}
        onScroll={({ currentTarget: { scrollLeft, clientWidth, scrollWidth } }) => { setEnds({ start: scrollLeft <= END_SLACK_PX, end: scrollLeft + clientWidth >= scrollWidth - END_SLACK_PX }) }}
        className="grid min-w-0 flex-1 snap-x snap-mandatory scroll-px-1 auto-cols-[calc((100%-1rem)/3)] grid-flow-col gap-2 overflow-x-auto p-1 [scrollbar-width:none] *:snap-start motion-safe:scroll-smooth sm:auto-cols-[calc((100%-1.5rem)/4)]"
      >
        {children}
      </ul>
      {withArrows && <Button variant="outline" size="icon" aria-label="Next" disabled={ends.end} className={arrowClass} onClick={() => { turn(1) }}><ChevronRight aria-hidden className="size-4" /></Button>}
    </div>
  )
}
