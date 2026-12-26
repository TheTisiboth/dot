import { type QueryClient } from '@tanstack/react-query'
import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import dackel from '@/assets/dackel.png'
import { useCan, useMe } from '@/lib/auth'
import { RootError } from '@/app/errorPage'
import { Logo } from '@/app/logo'
import { buttonVariants } from '@/components/ui/button'
import { ButtonLink } from '@/components/ui/buttonLink'
import { Card } from '@/components/ui/card'
import { MenuButton } from '@/components/ui/menuButton'
import { Page } from '@/components/ui/page'
import { PillGroup } from '@/components/ui/pillGroup'
import { MENU } from '@/app/menu'
import { type Orpc } from '@/lib/orpc'

interface RouterContext {
  orpc: Orpc;
  queryClient: QueryClient;
}

const MENU_ROW = buttonVariants({ variant: 'menu' })
const MENU_LINK = buttonVariants({ variant: 'menu', size: 'sm', className: 'px-2.5' })

export const Route = createRootRouteWithContext<RouterContext>()({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.me.queryOptions()),
  component: Layout,
  errorComponent: RootError,
  notFoundComponent: NotFound
})

function Layout() {
  const { name, picture, role } = useMe()
  const can = useCan()
  const pages = MENU.filter(({ permission }) => permission === undefined || can(permission))
  const account = `${name} · ${role}`
  return (
    // Its margins let the mouse through to the scene behind
    <div className="pointer-events-none mx-auto w-full max-w-[75rem] p-3 *:pointer-events-auto sm:p-6">
      <a href="#content" className={`${buttonVariants({ variant: 'outline' })} fixed top-2 left-2 z-20 not-focus:sr-only`}>Skip to the content</a>
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mb-8 xl:gap-x-5">
        <Logo />
        <nav className="-mx-3 max-xl:hidden">
          <PillGroup pill="tram" className="flex-wrap [--pill:var(--tram)]">
            {pages.map(({ to, label }) => (
              <Link key={to} to={to} className={MENU_LINK} activeOptions={{ exact: to === '/' }}>{label}</Link>
            ))}
          </PillGroup>
        </nav>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-sm">
          {picture && <img src={picture} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full bg-muted object-cover" />}
          <span className="grid leading-tight max-xl:hidden">
            <span className="truncate font-medium">{name}</span>
            <span className="text-xs text-muted-foreground">{role}</span>
          </span>
        </span>
        <a href="/auth/logout" className={`${MENU_LINK} max-xl:hidden`}>Log out</a>
        <MenuButton className="xl:hidden">
          {close => (
            <>
              <p className="truncate px-4 py-2 text-sm text-muted-foreground">{account}</p>
              <nav>
                <PillGroup pill="tram" className="flex-col [--pill:var(--tram)] *:h-11 *:justify-start">
                  {pages.map(({ to, label, icon: Icon }) => (
                    <Link key={to} to={to} onClick={close} className={MENU_ROW} activeOptions={{ exact: to === '/' }}>
                      <Icon aria-hidden className="size-4" />
                      {label}
                    </Link>
                  ))}
                  <a href="/auth/logout" className={MENU_ROW}>
                    <LogOut aria-hidden className="size-4" />
                    Log out
                  </a>
                </PillGroup>
              </nav>
            </>
          )}
        </MenuButton>
      </header>
      <main id="content" tabIndex={-1} className="outline-none motion-safe:*:animate-rise">
        <Outlet />
      </main>
    </div>
  )
}

function NotFound() {
  return (
    <Page title="Page not found">
      <Card className="flex flex-col items-start gap-4 self-start">
        <img src={dackel} alt="Alles für den Dackel, alles für den Club" lang="de" className="w-md max-w-full" />
        <p className="text-base">The Dackel must have buried it.</p>
        <ButtonLink to="/">Back to the overview</ButtonLink>
      </Card>
    </Page>
  )
}
