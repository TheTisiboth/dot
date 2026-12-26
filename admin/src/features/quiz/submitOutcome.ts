import { errorText } from '@/lib/errors'
import { type ApiOutputs } from '@/lib/orpc'

/** What the server said of a submit: applied, waiting for a review, or why it refused. */
export const submitOutcome = (result: ApiOutputs['submitQuizChange'] | undefined, error: Error | null): string | undefined => {
  if (error) return errorText(error)
  if (!result) return undefined
  return 'applied' in result ? 'Saved: the quiz uses it from now on.' : `Sent to the trainers for review. Follow it under Quiz requests (request ${result.requested}).`
}
