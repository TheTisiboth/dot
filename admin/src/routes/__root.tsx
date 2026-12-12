import { ORPCError } from '@orpc/client'
import { type QueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { type ErrorComponentProps, Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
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
  return (
    <div className="mx-auto max-w-5xl p-6">
      <header className="mb-8 flex items-center gap-6 border-b border-border pb-4">
        <span className="font-semibold">dot</span>
        <nav className="flex gap-4 text-sm">
          <Link to="/" activeProps={ACTIVE} activeOptions={{ exact: true }}>Overview</Link>
          <Link to="/trainings" activeProps={ACTIVE}>Trainings</Link>
          <Link to="/attendance" activeProps={ACTIVE}>Attendance</Link>
          <Link to="/quiz" activeProps={ACTIVE}>Quiz</Link>
          <Link to="/requests" activeProps={ACTIVE}>Requests</Link>
          <Link to="/settings" activeProps={ACTIVE}>Settings</Link>
        </nav>
        <span className="ml-auto text-sm text-muted-foreground">{`${me.name} · ${me.role}`}</span>
        <a href="/auth/logout" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Log out</a>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>
}

function RootError({ error }: ErrorComponentProps) {
  if (error instanceof ORPCError && error.code === 'UNAUTHORIZED') {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold">dot admin</h1>
        <a href="/auth/login" className={buttonVariants()}>Log in with Telegram</a>
      </Centered>
    )
  }
  if (error instanceof ORPCError && error.code === 'FORBIDDEN') {
    return (
      <Centered>
        <p>Only members of the admin chat can use the panel.</p>
        <a href="/auth/logout" className={buttonVariants({ variant: 'ghost' })}>Log out</a>
      </Centered>
    )
  }
  return <Centered><p>{`Something went wrong: ${error instanceof Error ? error.message : String(error)}`}</p></Centered>
}

function NotFound() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link to="/" className={buttonVariants({ variant: 'ghost' })}>Back to the overview</Link>
    </div>
  )
}
