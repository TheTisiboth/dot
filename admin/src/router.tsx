import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type RouterHistory, createRouter } from '@tanstack/react-router'
import { PageError } from './components/errorPage'
import { type Orpc } from './orpc'
import { routeTree } from './routeTree.gen'

export const createAppRouter = (orpc: Orpc, history?: RouterHistory) => {
  const queryClient = new QueryClient()
  return createRouter({
    routeTree,
    history,
    context: { orpc, queryClient },
    defaultPreload: 'intent',
    defaultErrorComponent: PageError,
    // The loaders fill the query cache: the router keeps no copy of its own
    defaultPreloadStaleTime: 0,
    Wrap: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
