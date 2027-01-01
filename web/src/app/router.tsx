import { createRootRoute, createRoute, createRouter, Outlet, useParams } from '@tanstack/react-router'
import { useEffect } from 'react'
import { isDay } from '@shared/days'
import { Shell } from './Shell'
import { useApp } from './store'
import { useMaybeMe } from './useMe'

function Root() {
  const me = useMaybeMe()
  if (me === undefined) return null
  if (!me) return <div>signed out</div>
  return <Shell><Outlet /></Shell>
}
const root = createRootRoute({ component: Root })
function GoToDay() {
  const { day } = useParams({ strict: false }) as { day: string }
  useEffect(() => { if (isDay(day)) useApp.getState().turnTo(day) }, [day])
  return null
}
const parent = () => root
const nothing = () => null
const tree = root.addChildren([
  createRoute({ getParentRoute: parent, path: '/', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/d/$day', component: GoToDay }),
  createRoute({ getParentRoute: parent, path: '/p/$id', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/map', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/chats', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/chats/$id', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/u/$username', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/join', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/find', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/activity', component: nothing }),
])
export const router = createRouter({ routeTree: tree, defaultPreload: false })
declare module '@tanstack/react-router' { interface Register { router: typeof router } }
