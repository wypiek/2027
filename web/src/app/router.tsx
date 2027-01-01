import { MotionConfig } from 'motion/react'
import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet, useParams, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { isDay } from '@shared/days'
import { ChatsScreen } from '@/screens/chats/ChatsScreen'
import { AdminScreen } from '@/screens/you/AdminScreen'
import { CreditsScreen } from '@/screens/you/CreditsScreen'
import { ProfileScreen } from '@/screens/you/ProfileScreen'
import { SettingsScreen } from '@/screens/you/SettingsScreen'
import { Join, Login } from '@/screens/door/Door'
import { Landing } from '@/screens/door/Landing'
import { PostScreen } from '@/screens/post/PostScreen'
import { Toasts } from '@/ui/Toasts'
import { Shell, useDayInk } from './Shell'
import { useApp } from './store'
import { useMaybeMe } from './useMe'

/** Without an account there is the front door, the way in, and any post made for everyone. */
function SignedOut() {
  const path = useRouterState({ select: (s) => s.location.pathname })
  const day = useApp((s) => s.day)
  useDayInk(day)
  if (path === '/join') return <Join />
  if (path === '/login') return <Login />
  if (path.startsWith('/p/')) return <div className="fixed inset-0 bg-day"><PostScreen key={path} id={path.slice(3)} /></div>
  return <Landing />
}
function Root() {
  const me = useMaybeMe()
  if (me === undefined) return null
  return (
    <MotionConfig reducedMotion={me?.settings.motion === 'calm' ? 'always' : 'user'} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
      {me ? <Shell><Outlet /></Shell> : <SignedOut />}
      <Toasts />
    </MotionConfig>
  )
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
  createRoute({ getParentRoute: parent, path: '/map', component: lazyRouteComponent(() => import('@/screens/map/MapScreen'), 'MapScreen') }),
  createRoute({ getParentRoute: parent, path: '/chats', component: ChatsScreen }),
  createRoute({ getParentRoute: parent, path: '/chats/$id', component: ChatsScreen }),
  createRoute({ getParentRoute: parent, path: '/u/$username', component: () => <ProfileScreen key={useParams({ strict: false }).username} /> }),
  createRoute({ getParentRoute: parent, path: '/join', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/login', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/find', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/activity', component: nothing }),
  createRoute({ getParentRoute: parent, path: '/settings', component: SettingsScreen }),
  createRoute({ getParentRoute: parent, path: '/admin', component: AdminScreen }),
  createRoute({ getParentRoute: parent, path: '/credits', component: CreditsScreen }),
])
export const router = createRouter({ routeTree: tree, defaultPreload: false })
declare module '@tanstack/react-router' { interface Register { router: typeof router } }
