import { type ReactNode } from 'react'
import { Alert } from '@/components/ui/feedback/alert'
import { Form, SubmitButton } from '@/components/ui/forms/fields/formParts'

/** A form saved as a whole: its fields, then Save and what came of it. */
export function SavedForm({ saved, refused, children }: { saved: boolean; refused: string | undefined; children: ReactNode }) {
  return (
    <Form className="@container flex flex-col gap-4">
      {/* Side by side where the form is wide enough */}
      <div className="grid items-start gap-6 @4xl:grid-cols-2">{children}</div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SubmitButton>Save</SubmitButton>
        {saved && <p role="status" className="text-sm">Saved, good human! The bot uses it from now on.</p>}
      </div>
      {refused !== undefined && <Alert>{refused}</Alert>}
    </Form>
  )
}
