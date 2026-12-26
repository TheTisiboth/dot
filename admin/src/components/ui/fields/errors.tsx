import { Alert } from '../alert'
import { useFieldContext } from './context'

/** The schema's messages for this field, from the form's validation. */
export function Errors() {
  const { state: { meta } } = useFieldContext()
  const messages = meta.errors.map(error => (error as { message?: string } | undefined)?.message).filter(message => message !== undefined)
  return messages.length > 0 && <Alert>{messages.join(', ')}</Alert>
}
