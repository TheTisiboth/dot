import { type ReactNode } from 'react'

/** The look of a text input or a select; under 16px, iOS zooms in on focus. */
export const INPUT = 'h-9 max-w-full rounded-md border border-border bg-card px-2 text-base sm:text-sm'

/** A control under its label. */
export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  )
}
