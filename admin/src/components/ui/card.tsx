import { type LucideIcon } from 'lucide-react'
import { type ComponentProps } from 'react'

const TONES = {
  neutral: 'bg-card',
  /** Pale, so that they show where to look without taking over: who joins stands out most, who cannot least. */
  joining: 'bg-success-soft',
  maybe: 'bg-warning-soft',
  out: 'bg-muted'
}

const SHAPE = 'paper rounded-shape border-2 border-ink p-4 [--panel-edge:transparent] [--ring:var(--primary)] sm:p-5'

/** A cream shape in ink on the jersey's green; never one in another. */
export const CARD = `${SHAPE} ${TONES.neutral}`

/** Facts that go together, or one item of a list. */
export function Card({ tone = 'neutral', className = '', ...props }: ComponentProps<'section'> & { tone?: keyof typeof TONES }) {
  return <section className={`${SHAPE} ${TONES[tone]} ${className}`} {...props} />
}

/** `as` h3 where the card is under a title of its own; `className` replaces the space under it. */
export function CardTitle({ as: Title = 'h2', icon: Icon, className = 'mb-2', children, ...props }: ComponentProps<'h2'> & { as?: 'h2' | 'h3'; icon?: LucideIcon }) {
  return (
    <Title className={`flex items-center gap-2 text-lg font-bold wrap-anywhere ${className}`} {...props}>
      {Icon && <Icon aria-hidden className="size-5 shrink-0" />}
      {children}
    </Title>
  )
}
