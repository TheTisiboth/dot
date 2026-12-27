import { Content, Icon, Item, ItemIndicator, ItemText, Portal, Root, Trigger, Value, Viewport } from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { FIELD, INPUT } from './input'
import { STATUS_FILLS } from '@/components/ui/display/pill'

/** A value and the text shown for it. */
export type Option = readonly [value: string, text: string]

// Radix keeps '' for "none picked yet": an option worth '' (Any, Not known yet) goes by this inside
const BLANK = '\u2205'

/**
 * shadcn/ui's select: one of the `options`, the `placeholder` while none is.
 * Named by its `Labelled`, or else by `label`. With a `tone`, it looks like the `Pill` of the status it changes, outlined as it can be pressed.
 */
export function Select({ value, options, onPick, placeholder, disabled, className = '', label, tone, invalid }: {
  value: string;
  options: readonly Option[];
  onPick: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  label?: string;
  tone?: keyof typeof STATUS_FILLS;
  invalid?: boolean;
}) {
  const picked = options.some(([option]) => option === value) ? value || BLANK : ''
  return (
    <Root value={picked} onValueChange={choice => { onPick(choice === BLANK ? '' : choice) }} disabled={disabled}>
      <Trigger aria-label={label} aria-invalid={invalid} className={`${tone ? `${FIELD} rounded-full font-semibold ${STATUS_FILLS[tone]}` : INPUT} inline-flex items-center justify-between gap-2 text-left whitespace-nowrap data-placeholder:text-muted-foreground *:first:truncate ${className}`}>
        <span><Value placeholder={placeholder} /></span>
        <Icon className="shrink-0"><ChevronDown aria-hidden className={tone ? 'size-4' : 'size-4 text-muted-foreground'} /></Icon>
      </Trigger>
      <Portal>
        <Content position="popper" sideOffset={4} collisionPadding={8} className="z-50 max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) overflow-hidden rounded-control border-2 border-ink bg-card shadow-lg">
          <Viewport className="p-1">
            {options.map(([option, text]) => (
              <Item key={option} value={option || BLANK} className="relative flex cursor-pointer items-center rounded-control py-2 pr-8 pl-2 text-sm -outline-offset-2 select-none data-disabled:opacity-50 data-highlighted:bg-muted">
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
