import { type Decorator } from '@storybook/react-vite'
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter, useLocation } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'

/** The pages are not in Storybook: says which one a link opened. */
function Opened({ start }: { start: string }) {
  const { pathname } = useLocation()
  return pathname !== start && <p role="status" className="mt-4 text-sm">{`Opened ${pathname}`}</p>
}

function InRouter({ start, children }: { start: string; children: ReactNode }) {
  const [router] = useState(() => createRouter({
    routeTree: createRootRoute({ component: () => (
      <>
        {children}
        <Opened start={start} />
      </>
    ) }),
    history: createMemoryHistory({ initialEntries: [start] })
  }))
  return <RouterProvider router={router} />
}

/** For the pieces with links: they need a router around them, on the page `start`. A bare `<a href="#…">` leaves Storybook. */
export const inRouterAt = (start: string): Decorator => Story => <InRouter start={start}><Story /></InRouter>
export const inRouter = inRouterAt('/')
