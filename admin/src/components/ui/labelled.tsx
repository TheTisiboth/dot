import { type ReactNode } from 'react'

/** A control under its label, which names it; on a phone, side by side or alone, they fill the line. */
export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 max-sm:grow text-sm font-medium *:font-normal">
      {label}
      {children}
    </label>
  )
}
