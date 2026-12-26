import { type ReactNode } from 'react'
import { Speech } from './speech'

/** In place of a list whose filters leave nothing; `showAll` is the link that drops them. */
export function NoMatch({ noun, showAll }: { noun: string; showAll: ReactNode }) {
  return (
    <Speech>
      <p>{`No ${noun} matches these filters.`}</p>
      {showAll}
    </Speech>
  )
}
