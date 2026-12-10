import { implement } from '@orpc/server'
import { type PanelUser } from '#panel/domain/access'
import { contract } from './contract'

const api = implement(contract).$context<{ user: PanelUser }>()

/** The procedures: each calls a use case, nothing else (DOT-014). */
export const router = api.router({
  me: api.me.handler(({ context }) => context.user)
})
