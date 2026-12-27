import { createLink } from '@tanstack/react-router'
import { type ComponentProps } from 'react'
import { type ButtonLook, buttonVariants } from './button'

/** A link that looks like a button, to an address outside the pages: another site, or the bot's login. */
export function ButtonAnchor({ variant, size, className, icon: Icon, children, ...props }: ComponentProps<'a'> & ButtonLook) {
  return (
    <a className={buttonVariants({ variant, size, className })} {...props}>
      {Icon && <Icon aria-hidden className="size-4" />}
      {children}
    </a>
  )
}

/** The same to a page of the panel. */
export const ButtonLink = createLink(ButtonAnchor)
