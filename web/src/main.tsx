import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { router } from './app/router'
import { queries } from './lib/api'

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queries}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
)

// A notification that was pressed while 2027 was open already: go there from here.
navigator.serviceWorker?.addEventListener('message', (event: MessageEvent<{ go?: string }>) => {
  if (!event.data.go) return
  const url = new URL(event.data.go, location.origin)
  if (url.origin === location.origin) router.history.push(url.pathname + url.search)
})
