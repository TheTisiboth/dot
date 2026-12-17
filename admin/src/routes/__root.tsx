import { type QueryClient } from '@tanstack/react-query'
import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import dackel from '@/assets/dackel.png'
import { useCan, useMe } from '@/auth'
import { RootError } from '@/components/errorPage'
import { Logo } from '@/components/logo'
import { buttonVariants } from '@/components/ui/button'
import { PillGroup } from '@/components/ui/pillGroup'
import { type Orpc } from '@/orpc'

interface RouterContext {
  orpc: Orpc;
  queryClient: QueryClient;
}

const MENU = buttonVariants({ variant: 'menu', size: 'sm' })

export const Route = createRootRouteWithContext<RouterContext>()({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.me.queryOptions()),
  component: Layout,
  errorComponent: RootError,
  notFoundComponent: NotFound
})

function Layout() {
  const { name, picture, role } = useMe()
  const can = useCan()
  return (
    // Its margins let the mouse through to the scene behind
    <div className="pointer-events-none mx-auto w-full max-w-[75rem] p-3 *:pointer-events-auto sm:p-6">
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-primary-foreground sm:mb-6 lg:gap-x-6">
        <Logo />
        <nav className="order-last w-full lg:order-none lg:-mx-3 lg:w-auto">
          <PillGroup className="flex-wrap [--pill:var(--tram)]">
            <Link to="/" className={MENU} activeOptions={{ exact: true }}>Overview</Link>
            <Link to="/calendar" className={MENU}>Calendar</Link>
            {can('manageTrainings') && <Link to="/trainings" className={MENU}>Trainings</Link>}
            <Link to="/tournaments" className={MENU}>Tournaments</Link>
            <Link to="/stats" className={MENU}>Stats</Link>
            <Link to="/quiz" className={MENU}>Quiz</Link>
            <Link to="/requests" className={MENU}>Quiz requests</Link>
            {can('editTrainingSettings') && <Link to="/settings" className={MENU}>Settings</Link>}
          </PillGroup>
        </nav>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-sm">
          {picture && <img src={picture} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full bg-muted object-cover" />}
          <span className="truncate">{`${name} · ${role}`}</span>
        </span>
        <a href="/auth/logout" className={MENU}>Log out</a>
      </header>
      <main className="rounded-2xl bg-background p-4 shadow-xl sm:p-6 motion-safe:*:animate-rise">
        <Outlet />
      </main>
    </div>
  )
}

function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <img src={dackel} alt="Alles für den Dackel, alles für den Club" lang="de" className="w-80 max-w-full motion-safe:transition-[scale] motion-safe:duration-700 motion-safe:sm:hover:scale-x-150" />
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p>The Dackel must have buried it.</p>
      <Link to="/" className={buttonVariants()}>Back to the overview</Link>
    </div>
  )
}
