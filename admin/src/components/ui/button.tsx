import { type VariantProps, cva } from 'class-variance-authority'
import { type ComponentProps } from 'react'

/** shadcn/ui's button styles, for links that look like buttons. */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        /** Any other than the main one: next to it, or alone. */
        outline: 'border border-control bg-card hover:bg-muted',
        /** Bare until hovered, so only where its place already says it can be pressed: a day of a calendar, a table's header, a cross in a pill. */
        ghost: 'hover:bg-muted',
        /** Opens the form that changes something. */
        edit: 'bg-tram/50 hover:bg-tram/70',
        /** Deletes or removes something: no way back but adding it again. */
        danger: 'border border-red-800/60 bg-red-100 text-red-800 hover:bg-red-200',
        /** The same as a bare cross, where a list has many of them. */
        remove: 'border border-red-800/60 bg-card text-red-800 hover:bg-red-100',
        /** In a PillGroup on the green of the page, for links. */
        menu: 'hover:bg-white/15 aria-[current=page]:text-foreground',
        /** In a `boxed` PillGroup, for buttons with `aria-pressed` and `Tabs`. */
        choice: 'hover:bg-foreground/5 aria-pressed:text-primary-foreground aria-[current=page]:text-primary-foreground'
      },
      size: {
        default: 'h-9 px-4 py-2',
        /** Narrower, as high: it stands in line with the fields. */
        sm: 'h-9 px-3',
        icon: 'group relative size-9',
        /** For a cross in a pill or a list's row: 24px, the smallest WCAG allows. */
        iconSm: 'group relative size-6'
      }
    },
    defaultVariants: { variant: 'default', size: 'default' }
  }
)

export function Button({ variant, size, className, type = 'button', ...props }: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={buttonVariants({ variant, size, className })} {...props} />
}
