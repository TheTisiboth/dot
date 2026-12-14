import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type RouterHistory, createRouter } from '@tanstack/react-router'
import { PageError } from './components/errorPage'
import { Scene } from './components/scene'
import { type Orpc } from './orpc'
import { routeTree } from './routeTree.gen'

export const createAppRouter = (orpc: Orpc, history?: RouterHistory) => {
  const queryClient: QueryClient = new QueryClient({
    // A write can change what any page shows, a refused one was made on old data: all is read again before the mutation's own callbacks run
    mutationCache: new MutationCache({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.key() }),
      onError: () => queryClient.invalidateQueries({ queryKey: orpc.key() })
    })
  })
  return createRouter({
    routeTree,
    history,
    context: { orpc, queryClient },
    defaultPreload: 'intent',
    defaultErrorComponent: PageError,
    // The loaders fill the query cache: the router keeps no copy of its own
    defaultPreloadStaleTime: 0,
    // Around every page, the login and the errors included
    InnerWrap: ({ children }) => (
      <>
        {children}
        <Scene />
      </>
    ),
    Wrap: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
