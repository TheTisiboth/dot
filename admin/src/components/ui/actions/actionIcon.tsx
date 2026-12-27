import { type LucideIcon } from 'lucide-react'
import { Tooltip } from '@/components/ui/feedback/tooltip'

/** What a button or link of size `icon` holds, as in every table: the action's icon, its label as the tooltip and accessible name. */
export function ActionIcon({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <Icon aria-hidden className="size-4" />
      <Tooltip>{label}</Tooltip>
    </>
  )
}
