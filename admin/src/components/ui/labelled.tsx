import { type ReactNode } from 'react'

/** A control under its label, which names it. */
export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium *:font-normal">
      {label}
      {children}
    </label>
  )
}
