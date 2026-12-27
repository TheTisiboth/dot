import { type ReactNode } from 'react'
import { Alert } from '@/components/ui/feedback/alert'
import { Hint } from '../hint'
import { Labelled } from '../labelled'
import { useFieldContext } from './context'

/** The schema's messages for this field, from the form's validation. */
export function Errors() {
  const { state: { meta } } = useFieldContext()
  const messages = meta.errors.map(error => (error as { message?: string } | undefined)?.message).filter(message => message !== undefined)
  return messages.length > 0 && <Alert>{messages.join(', ')}</Alert>
}

export interface FieldTexts { label: string; hint?: string; optional?: boolean }

/** A field's control under its label, over its hint and what is wrong with it. */
export function FieldFrame({ label, hint, optional = false, children }: FieldTexts & { children: ReactNode }) {
  return (
    <Labelled label={optional ? `${label} (optional)` : label}>
      {children}
      <Hint>{hint}</Hint>
      <Errors />
    </Labelled>
  )
}

/** The same for one field of several checkboxes or radios. */
export function ChoicesFrame({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1.5 text-sm">
      <legend className="mb-1.5 font-medium">{legend}</legend>
      {children}
      <Errors />
    </fieldset>
  )
}
