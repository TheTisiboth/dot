import { createFormHookContexts } from '@tanstack/react-form'

/** What ties the fields of the design system to TanStack Form: each reads and writes the field it is in. */
export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()
