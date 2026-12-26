import { type ReactNode } from 'react'
import { Alert } from '../alert'
import { Button } from '../button'
import { PanelButtons } from '../panel'
import { Refusal } from '../refusal'
import { useFormContext } from './context'

/** The first field that says what is wrong, under a finger or the next key: it may be off the screen. */
const focusFirstError = (form: HTMLElement) => {
  form.querySelector('[role=alert]')?.closest('label, fieldset')?.querySelector<HTMLElement>('input, textarea, button')?.focus()
}

/** The form element around the fields, which say what is wrong themselves, in place of the browser. */
export function Form({ className, children }: { className: string; children: ReactNode }) {
  const form = useFormContext()
  return (
    <form
      noValidate
      className={className}
      onSubmit={event => {
        event.preventDefault()
        const { currentTarget } = event
        // Refused by the server: the mutation's error, shown by the page, says why
        form.handleSubmit().catch(() => undefined).finally(() => {
          // Once the errors are on the page
          if (!form.state.isValid) requestAnimationFrame(() => { focusFirstError(currentTarget) })
        })
      }}
    >
      {children}
    </form>
  )
}

/** Off only while the form is being sent, or `waiting` for something else: pressed with an invalid field, it leads there. */
export function SubmitButton({ waiting = false, children }: { waiting?: boolean; children: string }) {
  const form = useFormContext()
  return (
    <form.Subscribe selector={state => state.isSubmitting}>
      {isSubmitting => <Button type="submit" disabled={isSubmitting || waiting} className="sm:self-start">{children}</Button>}
    </form.Subscribe>
  )
}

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

/** The form of a `Panel`: its fields, then the `action` that sends it, off while `pending`, the way back, and why the server refused. */
export function PanelForm({ action, pending, error = null, onBack, children }: { action: string; pending: boolean; error?: Error | null; onBack: () => void; children: ReactNode }) {
  return (
    <Form className="contents">
      {children}
      <PanelButtons>
        <Button type="submit" size="sm" disabled={pending}>{action}</Button>
        <Button variant="outline" size="sm" onClick={onBack}>Back</Button>
      </PanelButtons>
      <Refusal error={error} className="w-full" />
    </Form>
  )
}
