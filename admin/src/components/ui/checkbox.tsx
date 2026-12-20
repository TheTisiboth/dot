import { Check } from 'lucide-react'
import { type ComponentProps } from 'react'

// The browser's own input, so forms, keyboard and screen readers work as ever; only its look is ours
const BOX = 'peer size-4 shrink-0 cursor-pointer appearance-none border border-foreground/40 bg-card checked:border-primary checked:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50'

/** `className` places it: it holds the box and its tick. */
export function Checkbox({ className = '', ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <span className={`inline-grid shrink-0 place-items-center *:[grid-area:1/1] ${className}`}>
      <input type="checkbox" className={`${BOX} rounded-sm`} {...props} />
      <Check aria-hidden strokeWidth={3} className="pointer-events-none invisible size-3 text-primary-foreground peer-checked:visible" />
    </span>
  )
}

export function Radio({ className = '', ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return <input type="radio" className={`${BOX} rounded-full checked:shadow-[inset_0_0_0_3px_var(--card)] ${className}`} {...props} />
}
