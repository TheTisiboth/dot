import { ORPCError, implement } from '@orpc/server'
import { type Authentication } from '#panel/application/access'
import { type Permission, can } from '#panel/application/permissions'
import { contract } from './contract'

/** The procedures for a live session of someone who has `permission`. */
export const apiFor = (permission: Permission) => implement(contract)
  .$context<{ authentication: Authentication }>()
  .use(({ context: { authentication }, next }) => {
    if ('refused' in authentication) throw new ORPCError(authentication.refused === 'unauthenticated' ? 'UNAUTHORIZED' : 'FORBIDDEN')
    if (!can(authentication.user, permission)) throw new ORPCError('FORBIDDEN')
    return next({ context: { user: authentication.user } })
  })

/** A use case's refusal: a 400 naming it. */
export const refusal = (why: string) => new ORPCError('BAD_REQUEST', { message: `Nothing changed: ${why}` })
