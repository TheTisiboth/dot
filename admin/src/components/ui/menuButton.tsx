import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from '@radix-ui/react-popover'
import { Menu } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { buttonVariants } from './button'

/** A hamburger button on the green of the page, which opens `children` under it; they get what closes it. `className` goes to both, to hide them where the menu fits the page. */
export function MenuButton({ className = '', children }: { className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label="Menu" className={buttonVariants({ variant: 'menu', className })}>
        <Menu aria-hidden className="size-6" />
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent aria-label="Menu" align="end" sideOffset={4} collisionPadding={12} className={`z-50 max-h-(--radix-popover-content-available-height) w-64 overflow-y-auto rounded-2xl border border-white/20 bg-primary p-2 [--ring:var(--tram)] text-primary-foreground shadow-xl ${className}`}>
          {children(() => { setOpen(false) })}
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  )
}
