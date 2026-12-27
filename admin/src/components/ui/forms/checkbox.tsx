import { Check } from 'lucide-react'
import { type ComponentProps } from 'react'
import { Hint } from './hint'

// The browser's own input, so forms, keyboard and screen readers work as ever; only its look is ours
const BOX = 'peer size-5 shrink-0 cursor-pointer appearance-none border-2 border-control bg-field checked:bg-primary disabled:cursor-not-allowed disabled:opacity-50'

/** `className` places it: it holds the box and its tick. */
export function Checkbox({ className = '', ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <span className={`inline-grid shrink-0 place-items-center *:[grid-area:1/1] ${className}`}>
      <input type="checkbox" className={`${BOX} rounded-[0.35rem_0.25rem_0.4rem_0.3rem]`} {...props} />
      <Check aria-hidden strokeWidth={3} className="pointer-events-none invisible size-3.5 text-primary-foreground peer-checked:visible" />
    </span>
  )
}

/** A checkbox before its label, which may take several lines, and its hint. */
export function CheckboxLine({ label, hint, ...props }: Omit<ComponentProps<'input'>, 'type' | 'className'> & { label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <Checkbox {...props} className="mt-0.5" />
      <span className="flex flex-col">
        {label}
        <Hint>{hint}</Hint>
      </span>
    </label>
  )
}

export function Radio({ className = '', ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return <input type="radio" className={`${BOX} rounded-full checked:shadow-[inset_0_0_0_3px_var(--field)] ${className}`} {...props} />
}
