import { errorText } from '@/lib/errors'
import { Alert } from './alert'

/** Why the server refused, in its words, once it has. */
export function Refusal({ error, className = '' }: { error: Error | null; className?: string }) {
  return error && <Alert className={className}>{errorText(error)}</Alert>
}
