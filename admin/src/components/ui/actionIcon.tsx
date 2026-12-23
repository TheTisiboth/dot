import { Archive, ArchiveRestore, ArrowUp, Ban, CalendarClock, Eye, Maximize, Megaphone, Pencil, Undo2, X } from 'lucide-react'
import { Tooltip } from './tooltip'

const ACTIONS = {
  announce: { icon: Megaphone, label: 'Announce now' },
  cancel: { icon: Ban, label: 'Cancel training' },
  move: { icon: CalendarClock, label: 'Change training' },
  undo: { icon: Undo2, label: 'Back to the schedule' },
  fullScreen: { icon: Maximize, label: 'Full screen' },
  preview: { icon: Eye, label: 'Preview' },
  edit: { icon: Pencil, label: 'Edit' },
  archive: { icon: Archive, label: 'Archive' },
  unarchive: { icon: ArchiveRestore, label: 'Unarchive' },
  moveUp: { icon: ArrowUp, label: 'Move up' },
  remove: { icon: X, label: 'Remove' }
}

/** What a button or link of size `icon` holds: the action's icon, its label as the tooltip and accessible name. */
export function ActionIcon({ action }: { action: keyof typeof ACTIONS }) {
  const { icon: Icon, label } = ACTIONS[action]
  return (
    <>
      <Icon aria-hidden className="size-4" />
      <Tooltip>{label}</Tooltip>
    </>
  )
}
