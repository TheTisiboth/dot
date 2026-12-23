import { type ReactNode } from 'react'
import { CARD } from './card'

/** Fields that go together, in a card under their title: as wide as a line reads well, or `wide`, as its column. */
export function Group({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <fieldset className={`${CARD} flex w-full ${wide ? '' : 'max-w-xl'} min-w-0 flex-col gap-3`}>
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}
