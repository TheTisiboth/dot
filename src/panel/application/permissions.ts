import { type PanelUser, ROLES, type Role } from '#panel/domain/access'

/** What each role may do on top of the roles below it: the only place that ties a role to what it opens. */
const ADDED_BY = {
  user: ['usePanel', 'seeTeam', 'suggestQuizChanges'],
  trainer: ['seeTrainings', 'manageTrainings', 'seeTrainingSettings', 'editTrainingSettings', 'seeAllQuizRequests', 'reviewQuizChanges'],
  admin: ['seeBotSettings', 'editBotSettings', 'seeBotHealth']
} as const satisfies Record<Role, readonly string[]>

export type Permission = typeof ADDED_BY[Role][number]

/** A guest is outside the ladder: they see pages a user does not, and change nothing. The type takes no permission to write. */
const GUEST_MAY: Extract<Permission, 'usePanel' | `see${string}`>[] = ['usePanel', 'seeTrainings', 'seeTrainingSettings', 'seeAllQuizRequests', 'seeBotSettings']

export const permissionsOf = ({ role }: PanelUser): Permission[] =>
  role === 'guest' ? GUEST_MAY : ROLES.slice(0, ROLES.indexOf(role) + 1).flatMap<Permission>(held => ADDED_BY[held])

export const can = (user: PanelUser, permission: Permission): boolean => permissionsOf(user).includes(permission)
