import { type Permission } from '@/auth'
import { type FileRouteTypes } from '@/routeTree.gen'

interface MenuEntry {
  to: FileRouteTypes['to'];
  label: string;
  /** Shown only to whoever may open it. */
  permission?: Permission;
}

/** The pages of the menu, in its order: the tram of the scene has a stop for each. */
export const MENU: readonly MenuEntry[] = [
  { to: '/', label: 'Overview' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/trainings', label: 'Trainings', permission: 'manageTrainings' },
  { to: '/tournaments', label: 'Tournaments' },
  { to: '/tactics', label: 'Tactics' },
  { to: '/stats', label: 'Stats' },
  { to: '/quiz', label: 'Quiz' },
  { to: '/requests', label: 'Quiz requests' },
  { to: '/settings', label: 'Settings', permission: 'editTrainingSettings' }
]
