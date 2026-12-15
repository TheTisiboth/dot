import { Archive, ArchiveRestore, Ban, CalendarClock, Eye, Megaphone, Pencil, Undo2 } from 'lucide-react'

const ACTIONS = {
  announce: { icon: Megaphone, label: 'Announce now' },
  cancel: { icon: Ban, label: 'Cancel training' },
  move: { icon: CalendarClock, label: 'Change time or place' },
  undo: { icon: Undo2, label: 'Back to the schedule' },
  preview: { icon: Eye, label: 'Preview' },
  edit: { icon: Pencil, label: 'Edit' },
  archive: { icon: Archive, label: 'Archive' },
  unarchive: { icon: ArchiveRestore, label: 'Unarchive' }
}

/** What a button or link of size `icon` holds: the action's icon, its label as the tooltip and accessible name. */
export function ActionIcon({ action }: { action: keyof typeof ACTIONS }) {
  const { icon: Icon, label } = ACTIONS[action]
  return (
    <>
      <Icon aria-hidden className="size-4" />
      <span className="pointer-events-none absolute bottom-full z-10 mb-1 rounded-md bg-primary px-2 py-1 text-xs whitespace-nowrap text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </>
  )
}
