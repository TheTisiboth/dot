import { type ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/actions/button'
import { PillGroup } from './pillGroup'

/** What makes a link one of the `Tabs`. `exact`: to the router, a link to fewer search params is active too. */
export const tab = (open: boolean) => ({ 'className': buttonVariants({ variant: 'choice', size: 'sm' }), 'aria-current': open ? 'page' : undefined, 'activeOptions': { exact: true } }) as const

/** The views of a page, or of a part of it: links, one of them open. */
export function Tabs({ label, children }: { label: string; children: ReactNode }) {
  return <nav aria-label={label}><PillGroup boxed>{children}</PillGroup></nav>
}
