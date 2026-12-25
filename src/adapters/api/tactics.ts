import { type Tactics } from '#tactic/application/tactics'
import { apiFor, readApiFor, unlessRefused } from '#adapters/api/procedures'

const api = apiFor('usePanel')

export interface TacticDeps { tactics: Pick<Tactics, 'all' | 'add' | 'update' | 'remove'> }

export const tacticProcedures = ({ tactics }: TacticDeps) => ({
  tactics: readApiFor('usePanel').tactics.handler(() => tactics.all()),

  addTactic: api.addTactic.handler(async ({ input, context: { user } }) => unlessRefused(await tactics.add(input, user, new Date()))),

  updateTactic: api.updateTactic.handler(async ({ input: { id, baseVersion, details }, context: { user } }) => unlessRefused(await tactics.update(id, baseVersion, details, user, new Date()))),

  deleteTactic: apiFor('deleteTactics').deleteTactic.handler(async ({ input: { id }, context: { user } }) => unlessRefused(await tactics.remove(id, user, new Date())))
})
