import { type ReactNode } from 'react'
import dog from '@/assets/dog.svg'

/** The club's dog says it, on the ground: what matters most on a page, or that there is nothing to show and what to do about it. */
export function Speech({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end gap-5 sm:gap-7">
      <img src={dog} alt="" className="w-20 shrink-0 sm:w-36" />
      <div className="paper relative mb-6 flex min-w-0 flex-col gap-1 rounded-bubble text-base border-3 border-ink bg-card px-6 py-5 [--ring:var(--primary)] sm:mb-14 sm:px-9 sm:py-6">
        {children}
        {/* Over the border, so that the bubble is open to its tail */}
        <svg aria-hidden viewBox="0 0 30 30" className="absolute bottom-6 -left-[1.6rem] size-7.5">
          <path d="M30 4 3 27 30 19" className="fill-card stroke-ink" strokeWidth={3} strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  )
}
