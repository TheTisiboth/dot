import { Content, Icon, Item, ItemIndicator, ItemText, Portal, Root, Trigger, Value, Viewport } from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { INPUT } from './input'
import { TONE_DOTS } from './pill'

/** A value and the text shown for it. */
export type Option = readonly [value: string, text: string]

// Radix keeps '' for "none picked yet": an option worth '' (Any, Not known yet) goes by this inside
const BLANK = '\u2205'

/**
 * shadcn/ui's select: one of the `options`, the `placeholder` while none is.
 * Named by its `Labelled`, or else by `label`. With a `tone`, a dot in the colour of the status it changes.
 */
export function Select({ value, options, onPick, placeholder, disabled, className = '', label, tone, invalid }: {
  value: string;
  options: readonly Option[];
  onPick: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  label?: string;
  tone?: keyof typeof TONE_DOTS;
  invalid?: boolean;
}) {
  const picked = options.some(([option]) => option === value) ? value || BLANK : ''
  return (
    <Root value={picked} onValueChange={choice => { onPick(choice === BLANK ? '' : choice) }} disabled={disabled}>
      <Trigger aria-label={label} aria-invalid={invalid} className={`${INPUT} inline-flex items-center justify-between gap-2 text-left whitespace-nowrap data-placeholder:text-muted-foreground *:first:truncate ${className}`}>
        <span>
          {tone && <span aria-hidden className={`mr-2 inline-block size-2.5 rounded-full ${TONE_DOTS[tone]}`} />}
          <Value placeholder={placeholder} />
        </span>
        <Icon className="shrink-0"><ChevronDown aria-hidden className="size-4 text-muted-foreground" /></Icon>
      </Trigger>
      <Portal>
        <Content position="popper" sideOffset={4} collisionPadding={8} className="z-50 max-h-[min(18rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) rounded-md border border-border bg-card shadow-md">
          <Viewport className="p-1">
            {options.map(([option, text]) => (
              <Item key={option} value={option || BLANK} className="relative flex cursor-pointer items-center rounded-sm py-1.5 pr-8 pl-2 text-sm -outline-offset-2 select-none data-disabled:opacity-50 data-highlighted:bg-muted">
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
