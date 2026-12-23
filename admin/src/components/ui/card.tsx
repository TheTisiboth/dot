import { type ComponentProps } from 'react'

const TONES = {
  neutral: 'border-border bg-card',
  /** Pale, so that they show where to look without taking over: who joins stands out most, who cannot least. */
  joining: 'border-[#b5d3bc] bg-[#ebf5ec]',
  maybe: 'border-[#e8dbb0] bg-[#fdf9ea]',
  out: 'border-[#e0d4be] bg-[#f8f2e6]'
}

const SHAPE = 'rounded-md border p-4'

/** White on the page's paper. */
export const CARD = `${SHAPE} ${TONES.neutral}`

/** Facts that go together, or one item of a list. */
export function Card({ tone = 'neutral', className = '', ...props }: ComponentProps<'section'> & { tone?: keyof typeof TONES }) {
  return <section className={`${SHAPE} ${TONES[tone]} ${className}`} {...props} />
}
