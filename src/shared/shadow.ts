import { withTimeout } from './async'
import { EMOJIS } from './emojis'
import { errorMessage, log } from './logger'

/** Undefined when both answers agree, else what differs. */
export type Difference<T> = (primary: T, shadow: T) => string | undefined

/** For answers compared as they are: a number, a boolean, undefined. */
export const differentValue = <T>(primary: T, shadow: T): string | undefined =>
  primary === shadow ? undefined : `${String(primary)} vs ${String(shadow)}`

export interface ShadowCheck {
  /** Who answers, then who is checked against it. */
  names: readonly [primary: string, shadow: string];
  timeoutMs: number;
  /** Tells the operator about a mismatch. */
  report: (text: string) => Promise<unknown>;
}

/**
 * Answers with `primary`, and checks `shadow` against it: every comparison is logged, a mismatch
 * reported. The shadow never fails the call: its error or timeout is only logged.
 */
export const shadowed = async <T>(what: string, primary: () => Promise<T>, shadow: () => Promise<T>, difference: Difference<T>, { names: [primaryName, shadowName], timeoutMs, report }: ShadowCheck): Promise<T> => {
  // Settled either way, so a primary failure leaves no unhandled shadow rejection behind
  const checked = withTimeout(Promise.resolve().then(shadow), timeoutMs, `no answer within ${timeoutMs / 1000}s`)
    .then(value => ({ value }), (error: unknown) => ({ error }))
  const answer = await primary()
  const result = await checked

  if ('error' in result) {
    log.warn(`Shadow check, ${what}`, `${shadowName} failed: ${errorMessage(result.error)}`)
    return answer
  }
  const differs = difference(answer, result.value)
  if (differs === undefined) {
    log.bot(`Shadow check, ${what}: ${shadowName} matches ${primaryName}`)
    return answer
  }
  log.warn(`Shadow check, ${what}`, `${shadowName} differs from ${primaryName}: ${differs}`)
  await report(`${EMOJIS.WARNING} Storage mismatch, ${what}: ${shadowName} differs from ${primaryName}.\n${differs}`)
    .catch((error: unknown) => { log.error('Reporting a storage mismatch', error) })
  return answer
}
