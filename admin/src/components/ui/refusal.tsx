import { errorText } from '@/errors'

/** Why the server refused, in its words, once it has. */
export function Refusal({ error, className = '' }: { error: Error | null; className?: string }) {
  return error && <span role="alert" className={`text-red-700 ${className}`}>{errorText(error)}</span>
}
