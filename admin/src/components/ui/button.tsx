import { type VariantProps, cva } from 'class-variance-authority'
import { type LucideIcon } from 'lucide-react'
import { type ComponentProps } from 'react'

/** A thick lower edge, as on a key: fields have the same outline, but not this. Gone while pressed. */
const KEY = 'border-2 shadow-[0_3px_0_var(--edge)] active:translate-y-[3px] active:shadow-none'

/** shadcn/ui's button styles, for links that look like buttons. */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-control text-sm font-semibold transition-[background-color,translate,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        /** What the page or the form is for: one in sight, in the tram's yellow. */
        default: `${KEY} [--edge:var(--ink)] border-ink bg-tram text-ink hover:bg-tram-light`,
        /** Any other than the main one: next to it, or alone. */
        outline: `paper ${KEY} [--edge:var(--control)] border-control bg-field hover:bg-muted`,
        /** Bare until hovered, so only where its place already says it can be pressed: a day of a calendar, a table's header, a cross in a pill. */
        ghost: 'hover:bg-muted',
        /** Deletes or removes something: no way back but adding it again. */
        danger: `${KEY} [--edge:var(--danger)] border-danger bg-field text-danger hover:bg-danger-soft`,
        /** In a PillGroup on the green of the page, for links. */
        menu: 'hover:bg-white/15 aria-[current=page]:text-ink aria-[current=page]:hover:bg-transparent',
        /** In a `boxed` PillGroup, for buttons with `aria-pressed` and `Tabs`. */
        choice: 'hover:bg-foreground/5 aria-pressed:text-primary-foreground aria-[current=page]:text-primary-foreground'
      },
      size: {
        default: 'h-10 px-4 py-2',
        /** Narrower, as high: it stands in line with the fields. */
        sm: 'h-10 px-3.5',
        icon: 'group relative size-10',
        /** For a cross in a pill or a list's row: 24px, the smallest WCAG allows. */
        iconSm: 'group relative size-6'
      }
    },
    defaultVariants: { variant: 'default', size: 'default' }
  }
)

/** How a button looks, its `icon` before its words. */
export type ButtonLook = VariantProps<typeof buttonVariants> & { icon?: LucideIcon }

export function Button({ variant, size, className, type = 'button', icon: Icon, children, ...props }: ComponentProps<'button'> & ButtonLook) {
  return (
    <button type={type} className={buttonVariants({ variant, size, className })} {...props}>
      {Icon && <Icon aria-hidden className="size-4" />}
      {children}
    </button>
  )
}
