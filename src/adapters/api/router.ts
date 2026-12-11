import { ORPCError, implement } from '@orpc/server'
import { type Authentication } from '#panel/application/access'
import { contract } from './contract'

const api = implement(contract)
  .$context<{ authentication: Authentication }>()
  // Every procedure needs a live session of someone still in the admin chat
  .use(({ context: { authentication }, next }) => {
    if ('refused' in authentication) throw new ORPCError(authentication.refused === 'unauthenticated' ? 'UNAUTHORIZED' : 'FORBIDDEN')
    return next({ context: { user: authentication.user } })
  })

/** The procedures: each calls a use case, nothing else (DOT-014). */
export const router = api.router({
  me: api.me.handler(({ context }) => context.user)
})
