import { ORPCError, implement } from '@orpc/server'
import { type Authentication } from '#panel/application/access'
import { type Permission, can, readsOnly } from '#panel/application/permissions'
import { contract } from '#adapters/api/contract'

/** The procedures that only read, for whoever has `permission`, a guest included. */
export const readApiFor = (permission: Permission) => implement(contract)
  .$context<{ authentication: Authentication }>()
  .use(({ context: { authentication }, next }) => {
    if ('refused' in authentication) throw authentication.refused === 'unauthenticated' ? new ORPCError('UNAUTHORIZED', { message: 'Your login has expired: reload the page and log in again' }) : new ORPCError('FORBIDDEN')
    if (!can(authentication.user, permission)) throw new ORPCError('FORBIDDEN')
    return next({ context: { user: authentication.user } })
  })

/** The procedures for a live session of someone who has `permission`; a guest is told they cannot save. */
export const apiFor = (permission: Permission) => readApiFor(permission)
  .use(({ context: { user }, next }) => {
    if (readsOnly(user)) throw new ORPCError('FORBIDDEN', { message: 'Nothing changed: sniff around all you like, only the team can save' })
    return next()
  })

/** A use case's refusal: a 400 naming it. */
export const refusal = (why: string) => new ORPCError('BAD_REQUEST', { message: `Nothing changed: ${why}` })

/** A use case's result, unless it refused: then its refusal. */
export const unlessRefused = <Done extends object>(result: Done | { refused: string }): Done => {
  if ('refused' in result) throw refusal(result.refused)
  return result
}
