import { type ReactNode } from 'react'
import { CARD } from './card'

/** Fields that go together, in a card with their title, as wide as its column. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={`${CARD} flex w-full min-w-0 flex-col gap-3`}>
      {/* Floated, a legend sits in the card, not on its border */}
      <legend className="float-left text-base font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}
