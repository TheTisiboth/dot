import { CalendarDays, ChartColumn, CircleQuestionMark, Dumbbell, House, Inbox, type LucideIcon, Settings, Trophy, Waypoints } from 'lucide-react'
import { type Permission } from '@/lib/auth'
import { type FileRouteTypes } from '@/routeTree.gen'

export interface MenuEntry {
  to: FileRouteTypes['to'];
  label: string;
  icon: LucideIcon;
  /** Shown only to whoever may open it. */
  permission?: Permission;
}

/** The pages of the menu, in its order: the tram of the scene has a stop for each. */
export const MENU: readonly MenuEntry[] = [
  { to: '/', label: 'Overview', icon: House },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/trainings', label: 'Trainings', icon: Dumbbell, permission: 'manageTrainings' },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/tactics', label: 'Tactics', icon: Waypoints },
  { to: '/stats', label: 'Stats', icon: ChartColumn },
  { to: '/quiz', label: 'Quiz', icon: CircleQuestionMark },
  { to: '/requests', label: 'Quiz requests', icon: Inbox },
  { to: '/settings', label: 'Settings', icon: Settings, permission: 'editTrainerSettings' }
]
