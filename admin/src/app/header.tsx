import { Link } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import { buttonVariants } from '@/components/ui/actions/button'
import { MenuButton } from '@/components/ui/actions/menuButton'
import { PillGroup } from '@/components/ui/layout/pillGroup'
import { useCan, useMe } from '@/lib/auth'
import { Logo } from './logo'
import { MENU, type MenuEntry } from './menu'

const ROW = buttonVariants({ variant: 'menu' })
const LINK = buttonVariants({ variant: 'menu', size: 'sm', className: 'px-2.5' })
const LOGOUT = '/auth/logout'

function WideMenu({ pages }: { pages: MenuEntry[] }) {
  return (
    <nav className="-mx-3 max-xl:hidden">
      <PillGroup pill="tram" className="flex-wrap [--pill:var(--tram)]">
        {pages.map(({ to, label }) => (
          <Link key={to} to={to} className={LINK} activeOptions={{ exact: to === '/' }}>{label}</Link>
        ))}
      </PillGroup>
    </nav>
  )
}

/** Behind a button on a narrow screen, with who is signed in and the way out. */
function NarrowMenu({ pages, account }: { pages: MenuEntry[]; account: string }) {
  return (
    <MenuButton className="xl:hidden">
      {close => (
        <>
          <p className="truncate px-4 py-2 text-sm text-muted-foreground">{account}</p>
          <nav>
            <PillGroup pill="tram" className="flex-col [--pill:var(--tram)] *:h-11 *:justify-start">
              {pages.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} onClick={close} className={ROW} activeOptions={{ exact: to === '/' }}>
                  <Icon aria-hidden className="size-4" />
                  {label}
                </Link>
              ))}
              <a href={LOGOUT} className={ROW}>
                <LogOut aria-hidden className="size-4" />
                Log out
              </a>
            </PillGroup>
          </nav>
        </>
      )}
    </MenuButton>
  )
}

/** Over every page: the menu, only what the person may open, and who they are. */
export function Header() {
  const { name, picture, role } = useMe()
  const can = useCan()
  const pages = MENU.filter(({ permission }) => permission === undefined || can(permission))
  return (
    <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mb-8 xl:gap-x-5">
      <Logo />
      <WideMenu pages={pages} />
      <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-sm">
        {picture && <img src={picture} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full bg-muted object-cover" />}
        <span className="grid leading-tight max-xl:hidden">
          <span className="truncate font-medium">{name}</span>
          <span className="text-xs text-muted-foreground">{role}</span>
        </span>
      </span>
      <a href={LOGOUT} className={`${LINK} max-xl:hidden`}>Log out</a>
      <NarrowMenu pages={pages} account={`${name} · ${role}`} />
    </header>
  )
}
