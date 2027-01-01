import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { router } from './app/router'
import { queries } from './lib/api'

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queries}>
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
      <RouterProvider router={router} />
    </MotionConfig>
  </QueryClientProvider>,
)
