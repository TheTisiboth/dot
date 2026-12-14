import { type QueryClient } from '@tanstack/react-query'
import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import dog from '@/assets/dog.png'
import { useCan, useMe } from '@/auth'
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
  const { name, picture, role } = useMe()
  const can = useCan()
  return (
    <div className="mx-auto w-full max-w-6xl p-6">
      <header className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border pb-4">
        <span className="flex items-center gap-2 font-semibold">
          <img src={dog} alt="" className="size-10" />
          dot
        </span>
        <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <Link to="/" activeProps={ACTIVE} activeOptions={{ exact: true }}>Overview</Link>
          {can('manageTrainings') && <Link to="/trainings" activeProps={ACTIVE}>Trainings</Link>}
          <Link to="/attendance" activeProps={ACTIVE}>Attendance</Link>
          <Link to="/quiz" activeProps={ACTIVE}>Quiz</Link>
          <Link to="/requests" activeProps={ACTIVE}>Quiz requests</Link>
          {can('editTrainingSettings') && <Link to="/settings" activeProps={ACTIVE}>Settings</Link>}
        </nav>
        <span className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          {picture && <img src={picture} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full bg-muted object-cover" />}
          {`${name} · ${role}`}
        </span>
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
