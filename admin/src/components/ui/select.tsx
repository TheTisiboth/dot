import { Content, Icon, Item, ItemIndicator, ItemText, Portal, Root, Trigger, Value, Viewport } from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { INPUT } from './input'

/** A value and the text shown for it. */
export type Option = readonly [value: string, text: string]

// Radix keeps '' for "none picked yet": an option worth '' (Any, Not known yet) goes by this inside
const BLANK = '\u2205'

/**
 * shadcn/ui's select: one of the `options`, the `placeholder` while none is.
 * Named by its `Labelled`, or else by `label`.
 */
export function Select({ value, options, onPick, placeholder, disabled, className = '', label }: {
  value: string;
  options: readonly Option[];
  onPick: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  const picked = options.some(([option]) => option === value) ? value || BLANK : ''
  return (
    <Root value={picked} onValueChange={choice => { onPick(choice === BLANK ? '' : choice) }} disabled={disabled}>
      <Trigger aria-label={label} className={`${INPUT} inline-flex items-center justify-between gap-2 text-left whitespace-nowrap data-placeholder:text-muted-foreground *:first:truncate ${className}`}>
        <Value placeholder={placeholder} />
        <Icon className="shrink-0"><ChevronDown aria-hidden className="size-4 text-muted-foreground" /></Icon>
      </Trigger>
      <Portal>
        <Content position="popper" sideOffset={4} collisionPadding={8} className="z-50 max-h-[min(18rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) rounded-md border border-border bg-card shadow-md">
          <Viewport className="p-1">
            {options.map(([option, text]) => (
              <Item key={option} value={option || BLANK} className="relative flex cursor-pointer items-center rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-muted">
                <ItemText>{text}</ItemText>
                <ItemIndicator className="absolute right-2"><Check aria-hidden className="size-4" /></ItemIndicator>
              </Item>
            ))}
          </Viewport>
        </Content>
      </Portal>
    </Root>
  )
}
