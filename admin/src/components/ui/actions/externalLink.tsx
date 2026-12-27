import { type ComponentProps } from 'react'

/** A link in a text to another site, in a tab of its own. */
export function ExternalLink({ className = 'link', ...props }: ComponentProps<'a'>) {
  return <a target="_blank" rel="noreferrer" className={className} {...props} />
}
