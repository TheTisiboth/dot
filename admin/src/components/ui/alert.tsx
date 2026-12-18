import { type ReactNode } from 'react'

/** Something went wrong or needs a hand: in red, read out as soon as it shows. */
export function Alert({ className = '', children }: { className?: string; children: ReactNode }) {
  return <span role="alert" className={`text-sm text-red-700 ${className}`}>{children}</span>
}
