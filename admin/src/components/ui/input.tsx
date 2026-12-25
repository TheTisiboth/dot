import { type ComponentProps } from 'react'

/** The look of every field: a text, a select, a picker; under 16px, iOS zooms in on focus. */
/** The size and outline of a field, without its corners and fill. */
export const FIELD = 'paper h-10 max-w-full border-2 border-control px-3 text-base disabled:opacity-50 sm:text-sm'
export const INPUT = `${FIELD} rounded-control bg-field placeholder:text-muted-foreground aria-invalid:border-danger aria-invalid:bg-danger-soft`

/** A text, number, link or search field; dates and times have their pickers. */
export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`${INPUT} ${className}`} {...props} />
}

export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea rows={3} className={`${INPUT} h-auto py-2 ${className}`} {...props} />
}
