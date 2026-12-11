import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { apiClient, orpcFor } from './orpc'
import { createAppRouter } from './router'
import './index.css'

const router = createAppRouter(orpcFor(apiClient))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
)
