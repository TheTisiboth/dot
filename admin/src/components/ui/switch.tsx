import { type ComponentProps } from 'react'

/** Turns a whole feature on or off; a choice within one is a Checkbox. The browser's own input: only its look is ours. */
export function Switch(props: Omit<ComponentProps<'input'>, 'type' | 'role' | 'className'>) {
  return (
    <span className="inline-grid shrink-0 items-center *:[grid-area:1/1]">
      <input type="checkbox" role="switch" className="peer h-6 w-10 cursor-pointer appearance-none rounded-full bg-control transition-colors checked:bg-primary disabled:cursor-not-allowed disabled:opacity-50" {...props} />
      <span className="pointer-events-none ml-1 size-4 rounded-full bg-card transition-transform peer-checked:translate-x-4" />
    </span>
  )
}
