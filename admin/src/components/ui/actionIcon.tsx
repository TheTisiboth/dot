import { Archive, ArchiveRestore, ArrowUp, Ban, CalendarClock, Check, Maximize, Megaphone, Pencil, Undo2, X } from 'lucide-react'
import { Tooltip } from './tooltip'

const ACTIONS = {
  announce: { icon: Megaphone, label: 'Announce now' },
  cancel: { icon: Ban, label: 'Cancel training' },
  move: { icon: CalendarClock, label: 'Change training' },
  undo: { icon: Undo2, label: 'Back to the schedule' },
  edit: { icon: Pencil, label: 'Edit' },
  archive: { icon: Archive, label: 'Archive' },
  unarchive: { icon: ArchiveRestore, label: 'Unarchive' },
  approve: { icon: Check, label: 'Approve' },
  reject: { icon: X, label: 'Reject' },
  fullScreen: { icon: Maximize, label: 'Full screen' },
  moveUp: { icon: ArrowUp, label: 'Move up' },
  remove: { icon: X, label: 'Remove' }
}

/** What a button or link of size `icon` holds, as in every table: the action's icon, its label as the tooltip and accessible name. */
export function ActionIcon({ action }: { action: keyof typeof ACTIONS }) {
  const { icon: Icon, label } = ACTIONS[action]
  return (
    <>
      <Icon aria-hidden className="size-4" />
      <Tooltip>{label}</Tooltip>
    </>
  )
}
