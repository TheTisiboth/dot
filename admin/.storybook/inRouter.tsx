import { type Decorator } from '@storybook/react-vite'
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'

function InRouter({ children }: { children: ReactNode }) {
  const [router] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => children }), history: createMemoryHistory() }))
  return <RouterProvider router={router} />
}

/** For the pieces with links: they need a router around them. */
export const inRouter: Decorator = Story => <InRouter><Story /></InRouter>
