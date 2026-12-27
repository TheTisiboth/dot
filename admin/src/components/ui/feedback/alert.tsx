import { TriangleAlert } from 'lucide-react'
import { type ReactNode } from 'react'

/** Something went wrong or needs a hand: in red, read out as soon as it shows. On its own colour, so that it reads on the ground and on paper. */
export function Alert({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <span role="alert" className={`flex w-fit gap-1.5 rounded-control bg-danger-soft px-2.5 py-1 text-sm font-medium text-danger ${className}`}>
      <TriangleAlert aria-hidden className="h-lh w-4 shrink-0" />
      <span className="min-w-0 first-letter:uppercase">{children}</span>
    </span>
  )
}
