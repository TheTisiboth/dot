import { type ReactNode } from 'react'
import { Hint } from '../hint'
import { Labelled } from '../labelled'
import { Errors } from './errors'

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
