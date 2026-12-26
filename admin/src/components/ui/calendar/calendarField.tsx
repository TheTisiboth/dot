import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from '@radix-ui/react-popover'
import { CalendarIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { buttonVariants } from '../button'
import { INPUT } from '../input'

const DAY_BUTTON = buttonVariants({ variant: 'ghost', size: 'icon' })
const ARROW = buttonVariants({ variant: 'outline', size: 'icon' })

/** shadcn/ui's calendar look, for both pickers. */
export const CALENDAR_CLASSES = {
  months: 'relative',
  nav: 'absolute inset-x-0 top-0 flex justify-between',
  button_previous: `${ARROW} aria-disabled:opacity-50`,
  button_next: `${ARROW} aria-disabled:opacity-50`,
  month_caption: 'mb-2 flex h-10 items-center justify-center text-sm font-medium',
  chevron: 'size-4',
  weekday: 'size-10 text-xs font-normal text-muted-foreground',
  day: 'p-0 text-center',
  day_button: `${DAY_BUTTON} font-normal`,
  today: '[&>button]:font-bold [&>button]:underline [&>button]:underline-offset-4',
  outside: 'opacity-40',
  disabled: 'opacity-40 [&>button]:pointer-events-none',
  selected: '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary'
}

/**
 * A field that shows `text`, the `placeholder` while there is none, and opens `children` under it,
 * which get what closes it. A combobox, so that its label names it and its text says its value.
 */
export function CalendarField({ text, placeholder, invalid, children }: { text: string | undefined; placeholder: string; invalid?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger role="combobox" aria-invalid={invalid} className={`${INPUT} flex items-center sm:w-48 justify-between gap-2 whitespace-nowrap ${text === undefined ? 'text-muted-foreground' : ''}`}>
        {text ?? placeholder}
        <CalendarIcon aria-hidden className="size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent aria-label="Calendar" align="start" sideOffset={4} collisionPadding={8} className="z-50 flex flex-col items-start gap-2 rounded-shape border-2 border-ink bg-card p-3 shadow-lg">
          {children(() => { setOpen(false) })}
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  )
}
