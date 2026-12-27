import { type ReactNode } from 'react'

/** What is known of something, each a `Fact`; `className` lays them out. */
export function Facts({ className, children }: { className: string; children: ReactNode }) {
  return <dl className={`grid gap-x-4 gap-y-3 ${className}`}>{children}</dl>
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
