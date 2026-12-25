import { type ComponentProps } from 'react'

// Scoped, so that several groups on a page do not take each other's pill
const SELECTED = '[anchor-scope:--selected] *:aria-pressed:[anchor-name:--selected] *:aria-[current=page]:[anchor-name:--selected]'
const WITHOUT_ANCHORS = 'not-supports-[anchor-scope:--selected]:*:aria-pressed:bg-(--pill) not-supports-[anchor-scope:--selected]:*:aria-[current=page]:bg-(--pill)'

const PILLS = {
  plain: 'rounded-control bg-(--pill)',
  /** The team's tram, with the red stripe along its bottom. */
  tram: 'rounded-control border-2 border-ink bg-linear-to-t from-tram-red from-15% to-tram to-15%'
}

/**
 * A row of buttons or links, with a `pill` gliding under the pressed button or the link to the open page: in `--pill`, or the tram, for the menu.
 * `boxed`, so that the others read as buttons too.
 */
export function PillGroup({ boxed = false, pill = 'plain', className = '', children, ...props }: ComponentProps<'div'> & { boxed?: boolean; pill?: keyof typeof PILLS }) {
  return (
    <div className={`relative isolate flex gap-1 ${SELECTED} ${WITHOUT_ANCHORS} ${boxed ? 'paper w-fit flex-wrap rounded-shape border-2 border-control bg-field p-1 [--ring:var(--primary)]' : ''} ${className}`} {...props}>
      <span className={`absolute top-[anchor(top)] left-[anchor(left)] -z-10 h-[anchor-size(height)] w-[anchor-size(width)] ease-settle [position-anchor:--selected] not-supports-[anchor-scope:--selected]:hidden motion-safe:transition-[top,left,width] motion-safe:duration-400 ${PILLS[pill]}`} />
      {children}
    </div>
  )
}
