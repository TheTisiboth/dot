import { type ReactNode } from 'react'
import { CARD } from './card'

/** Fields that go together, in a card under their title. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={`${CARD} flex w-full max-w-xl min-w-0 flex-col gap-3`}>
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}
