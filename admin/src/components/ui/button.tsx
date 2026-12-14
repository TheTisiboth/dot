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
        /** On the green of the page; the link to the open page is the tram's yellow, or the menu's yellow pill glides under it. */
        menu: 'hover:bg-white/15 data-[status=active]:text-foreground data-[status=active]:[anchor-name:--open-page] data-[status=active]:not-supports-[anchor-name:--open-page]:bg-tram'
      },
      size: { default: 'h-9 px-4 py-2', sm: 'h-8 px-3', icon: 'group relative size-8' }
    },
    defaultVariants: { variant: 'default', size: 'default' }
  }
)

export function Button({ variant, size, className, type = 'button', ...props }: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={buttonVariants({ variant, size, className })} {...props} />
}
