import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { updateOnReturn } from './autoUpdate'
import { apiClient, orpcFor } from './orpc'
import { OpenInTab } from './components/errorPage'
import { createAppRouter } from './router'
import { enterFromTelegram, startPage } from './telegramApp'
import './index.css'

const root = createRoot(document.getElementById('root')!)

// Only Telegram Web frames the panel (frame-ancestors), for the Mini App; a login there would keep no cookie
if (window.self === window.top) {
  updateOnReturn(() => { window.location.reload() })
  // The router reads the address once: after a Mini App login has moved to the page its link named
  void enterFromTelegram().finally(() => {
    root.render(
      <StrictMode>
        <RouterProvider router={createAppRouter(orpcFor(apiClient))} />
      </StrictMode>
    )
  })
} else {
  root.render(
    <StrictMode>
      <OpenInTab href={startPage()} />
    </StrictMode>
  )
}
