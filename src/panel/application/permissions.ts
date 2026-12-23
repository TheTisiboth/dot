import { type PanelUser, ROLES, type Role } from '#panel/domain/access'

/** What each role may do on top of the roles below it: the only place that ties a role to what it opens. */
const ADDED_BY = {
  user: ['usePanel'],
  trainer: ['manageTrainings', 'editTrainingSettings', 'reviewQuizChanges', 'deleteTournaments', 'deleteTactics'],
  admin: ['editBotSettings', 'seeBotHealth']
} as const satisfies Record<Role, readonly string[]>

export type Permission = typeof ADDED_BY[Role][number]

/** A guest holds a trainer's, to see what a trainer sees: `readsOnly` is what keeps them from writing. */
export const permissionsOf = ({ role }: PanelUser): Permission[] =>
  ROLES.slice(0, ROLES.indexOf(role === 'guest' ? 'trainer' : role) + 1).flatMap<Permission>(held => ADDED_BY[held])

export const can = (user: PanelUser, permission: Permission): boolean => permissionsOf(user).includes(permission)

export const readsOnly = ({ role }: PanelUser): boolean => role === 'guest'
