import { type VariantProps, cva } from 'class-variance-authority'
import { type ReactNode } from 'react'

const pillVariants = cva('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', {
  variants: {
    tone: {
      neutral: 'bg-muted',
      /** Waiting on someone, or close to a deadline: the tram's yellow. */
      warning: 'bg-tram/50',
      success: 'bg-primary text-primary-foreground',
      danger: 'bg-red-100 text-red-800'
    }
  },
  defaultVariants: { tone: 'neutral' }
})

/** The same colours as a dot, where a filled pill would pass for a button. */
export const TONE_DOTS = { neutral: 'bg-muted-foreground', warning: 'bg-tram', success: 'bg-primary', danger: 'bg-red-700' }

/** A status, short, in the colour of how it goes. */
export function Pill({ tone, children }: VariantProps<typeof pillVariants> & { children: ReactNode }) {
  return <span className={pillVariants({ tone })}>{children}</span>
}
