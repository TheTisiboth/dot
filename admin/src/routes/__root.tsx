import { type QueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { RootError } from '@/components/errorPage'
import { buttonVariants } from '@/components/ui/button'
import { type Orpc } from '@/orpc'

interface RouterContext {
  orpc: Orpc;
  queryClient: QueryClient;
}

const ACTIVE = { className: 'font-medium' }

export const Route = createRootRouteWithContext<RouterContext>()({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.me.queryOptions()),
  component: Layout,
  errorComponent: RootError,
  notFoundComponent: NotFound
})

function Layout() {
  const { orpc } = Route.useRouteContext()
  const { data: me } = useSuspenseQuery(orpc.me.queryOptions())
  const isTrainer = me.roles.includes('trainer')
  return (
    <div className="mx-auto max-w-5xl p-6">
      <header className="mb-8 flex items-center gap-6 border-b border-border pb-4">
        <span className="font-semibold">dot</span>
        <nav className="flex gap-4 text-sm">
          <Link to="/" activeProps={ACTIVE} activeOptions={{ exact: true }}>Overview</Link>
          {isTrainer && <Link to="/trainings" activeProps={ACTIVE}>Trainings</Link>}
          <Link to="/attendance" activeProps={ACTIVE}>Attendance</Link>
          <Link to="/quiz" activeProps={ACTIVE}>Quiz</Link>
          <Link to="/requests" activeProps={ACTIVE}>Requests</Link>
          {isTrainer && <Link to="/settings" activeProps={ACTIVE}>Settings</Link>}
        </nav>
        <span className="ml-auto text-sm text-muted-foreground">{`${me.name} · ${me.roles.at(-1)}`}</span>
        <a href="/auth/logout" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Log out</a>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

function NotFound() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link to="/" className={buttonVariants({ variant: 'ghost' })}>Back to the overview</Link>
    </div>
  )
}
