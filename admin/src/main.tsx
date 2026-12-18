import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { apiClient, orpcFor } from './orpc'
import { createAppRouter } from './router'
import { enterFromTelegram } from './telegramApp'
import './index.css'

// The router reads the address once: after a Mini App login has moved to the page its link named
void enterFromTelegram().finally(() => {
  const router = createAppRouter(orpcFor(apiClient))
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  )
})
