import { type QueryClient } from '@tanstack/react-query'
import { Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { RootError } from '@/app/errorPage'
import { Header } from '@/app/header'
import { PageNotFound } from '@/app/notFound'
import { buttonVariants } from '@/components/ui/actions/button'
import { type Orpc } from '@/lib/orpc'

interface RouterContext {
  orpc: Orpc;
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  loader: ({ context: { orpc, queryClient } }) => queryClient.ensureQueryData(orpc.me.queryOptions()),
  component: Layout,
  errorComponent: RootError,
  notFoundComponent: PageNotFound
})

function Layout() {
  return (
    // Its margins let the mouse through to the scene behind
    <div className="pointer-events-none mx-auto w-full max-w-[75rem] p-3 *:pointer-events-auto sm:p-6">
      <a href="#content" className={`${buttonVariants({ variant: 'outline' })} fixed top-2 left-2 z-20 not-focus:sr-only`}>Skip to the content</a>
      <Header />
      <main id="content" tabIndex={-1} className="outline-none motion-safe:*:animate-rise">
        <Outlet />
      </main>
    </div>
  )
}
