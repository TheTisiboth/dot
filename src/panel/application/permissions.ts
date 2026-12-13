import { type PanelUser, ROLES, type Role } from '#panel/domain/access'

/** What each role may do on top of the roles below it: the only place that ties a role to what it opens. */
const ADDED_BY = {
  user: ['usePanel'],
  trainer: ['manageTrainings', 'editTrainingSettings', 'reviewQuizChanges'],
  admin: ['editBotSettings', 'seeBotHealth']
} as const satisfies Record<Role, readonly string[]>

export type Permission = typeof ADDED_BY[Role][number]

export const permissionsOf = ({ role }: PanelUser): Permission[] =>
  ROLES.slice(0, ROLES.indexOf(role) + 1).flatMap<Permission>(held => ADDED_BY[held])

export const can = (user: PanelUser, permission: Permission): boolean => permissionsOf(user).includes(permission)
