import { type LucideIcon } from 'lucide-react'
import { type ReactNode } from 'react'

/** A line of text after its icon, which stays on the first line when the text takes several. */
export function IconLine({ icon: Icon, className = '', children }: { icon: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <p className={`flex gap-2 ${className}`}>
      <Icon aria-hidden className="h-lh w-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
