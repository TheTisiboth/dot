import { type ComponentProps } from 'react'

/** The look of every field: a text, a select, a picker; under 16px, iOS zooms in on focus. */
export const INPUT = 'h-9 max-w-full rounded-md border border-control bg-card px-2 text-base placeholder:text-muted-foreground aria-invalid:border-2 aria-invalid:border-red-700 disabled:opacity-50 sm:text-sm'

/** A text, number, link or search field; dates and times have their pickers. */
export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`${INPUT} ${className}`} {...props} />
}

export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea rows={3} className={`${INPUT} h-auto py-2 ${className}`} {...props} />
}
