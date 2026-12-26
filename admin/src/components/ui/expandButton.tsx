import { type ComponentProps } from 'react'
import { Button } from './button'

/** Opens what is under it, and closes it again. */
export function ExpandButton({ open, setOpen, ...props }: Omit<ComponentProps<typeof Button>, 'onClick'> & { open: boolean; setOpen: (open: boolean) => void }) {
  return <Button size="sm" aria-expanded={open} onClick={() => { setOpen(!open) }} {...props} />
}
