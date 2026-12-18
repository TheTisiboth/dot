import { type ComponentProps } from 'react'

/** White on the page's paper. */
export const CARD = 'rounded-md border border-border bg-card p-4'

/** Facts that go together, or one item of a list. */
export function Card({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={`${CARD} ${className}`} {...props} />
}
