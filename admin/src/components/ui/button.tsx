import { type VariantProps, cva } from 'class-variance-authority'
import { type ComponentProps } from 'react'

/** shadcn/ui's button styles, for links that look like buttons. */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        ghost: 'hover:bg-muted',
        /** Next to a primary one, or alone where a ghost would not read as a button. */
        outline: 'border border-border bg-card hover:bg-muted',
        /** Opens the form that changes something. */
        edit: 'bg-tram/50 hover:bg-tram/70',
        /** Deletes or removes something: no way back but adding it again. */
        danger: 'bg-red-100 text-red-800 hover:bg-red-200',
        /** The same as a bare cross, where a list has many of them. */
        remove: 'text-red-800 hover:bg-red-100',
        /** In a PillGroup on the green of the page, for links. */
        menu: 'hover:bg-white/15 data-[status=active]:text-foreground',
        /** In a PillGroup on a light background, for buttons with `aria-pressed`. */
        choice: 'hover:bg-foreground/5 aria-pressed:text-primary-foreground',
        /** A tab of the page, for links: `active` on the one open. */
        tab: ''
      },
      active: { true: 'bg-primary text-primary-foreground hover:bg-primary/90', false: 'hover:bg-muted' },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 px-3',
        icon: 'group relative size-8'
      }
    },
    defaultVariants: { variant: 'default', size: 'default' }
  }
)

export function Button({ variant, size, className, type = 'button', ...props }: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={buttonVariants({ variant, size, className })} {...props} />
}
