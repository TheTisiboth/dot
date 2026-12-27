import { type ReactNode } from 'react'
import { CARD } from '@/components/ui/layout/card'

/** Fields that go together, in a card with their title, as wide as its column. */
export function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={`${CARD} flex w-full min-w-0 flex-col gap-4`}>
      {/* Floated, a legend sits in the card, not on its border */}
      <legend className="float-left text-lg font-bold">{title}</legend>
      {children}
    </fieldset>
  )
}
