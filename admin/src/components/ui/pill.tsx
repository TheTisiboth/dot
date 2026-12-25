import { type ReactNode } from 'react'

/** How it goes, as a fill: each is seen on the paper and on the ground, under ink. */
export const STATUS_FILLS = {
  neutral: 'bg-status-neutral',
  /** Waiting on someone, or close to a deadline: the tram's yellow. */
  warning: 'bg-tram',
  success: 'bg-status-success',
  danger: 'bg-status-danger'
}

/** A status, short, in the colour of how it goes. Without ink around it: that is what can be pressed. */
export function Pill({ tone = 'neutral', children }: { tone?: keyof typeof STATUS_FILLS; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ink ${STATUS_FILLS[tone]}`}>{children}</span>
}
