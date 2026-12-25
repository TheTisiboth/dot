import { type ReactNode } from 'react'

/** Over a part of a page, on the ground, as the dog writes. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-ink text-2xl leading-none">{children}</h2>
}
