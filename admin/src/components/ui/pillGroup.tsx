import { type ComponentProps } from 'react'

// Scoped, so that several groups on a page do not take each other's pill
const SELECTED = '[anchor-scope:--selected] *:aria-pressed:[anchor-name:--selected] *:aria-[current=page]:[anchor-name:--selected]'
const WITHOUT_ANCHORS = 'not-supports-[anchor-scope:--selected]:*:aria-pressed:bg-(--pill) not-supports-[anchor-scope:--selected]:*:aria-[current=page]:bg-(--pill)'

/** A row of buttons or links, with a pill in `--pill` gliding under the pressed button or the link to the open page; `boxed` on a light background, so that the others read as buttons too. */
export function PillGroup({ boxed = false, className = '', children, ...props }: ComponentProps<'div'> & { boxed?: boolean }) {
  return (
    <div className={`relative isolate flex gap-1 ${SELECTED} ${WITHOUT_ANCHORS} ${boxed ? 'w-fit flex-wrap rounded-3xl border border-control bg-muted p-1' : ''} ${className}`} {...props}>
      <span className="absolute top-[anchor(top)] left-[anchor(left)] -z-10 h-[anchor-size(height)] w-[anchor-size(width)] rounded-full bg-(--pill) ease-[cubic-bezier(0.3,1.2,0.5,1)] [position-anchor:--selected] not-supports-[anchor-scope:--selected]:hidden motion-safe:transition-[top,left,width] motion-safe:duration-500" />
      {children}
    </div>
  )
}
