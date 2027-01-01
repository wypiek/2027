import { useNavigate, useRouterState } from '@tanstack/react-router'
import { Bell, Plus, Search } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'
import { dateNumber, toneOf } from '@shared/days'
import { GlassButton } from '@/components/liquid-glass'
import { GlassTabBar } from '@/components/liquid-glass/glass-tab-bar'
import { cn } from '@/lib/cn'
import { useWide } from '@/lib/hooks'
import { setSounds } from '@/lib/sound'
import { useDark } from '@/lib/theme'
import { DayScreen } from '@/screens/day/DayScreen'
import { StickerTray } from '@/screens/day/StickerTray'
import { Composer } from '@/screens/compose/Composer'
import { PostScreen } from '@/screens/post/PostScreen'
import { ActivityPanel } from '@/screens/you/ActivityPanel'
import { FindScreen } from '@/screens/you/FindScreen'
import { Face } from '@/ui/Face'
import { ChatIcon, DayIcon, MapIcon } from '@/ui/icons'
import { StickerArt } from '@/ui/StickerArt'
import { Wordmark } from '@/ui/Wordmark'
import { Boops } from './Boops'
import { connect, disconnect } from './live'
import { useApp, useToday } from './store'
import { useMe } from './useMe'

/** The whole app wears the colour of the day being looked at. */
export function useDayInk(day: string) {
  useEffect(() => {
    const tone = toneOf(day)
    const root = document.documentElement.style
    root.setProperty('--day-bg', tone.bg)
    root.setProperty('--day-num', tone.num)
    root.setProperty('--day-ink', tone.ink)
  }, [day])
}

const Count = ({ n }: { n: number }) => (
  <AnimatePresence>
    {n > 0 && (
      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }} className="pointer-events-none absolute -top-1 -right-1 z-20 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[#ff2e44] px-1.5 text-[13px] font-extrabold text-white">
        {n > 99 ? '99+' : n}
      </motion.span>
    )}
  </AnimatePresence>
)

export function Shell({ children }: { children: ReactNode }) {
  const me = useMe()
  const go = useNavigate()
  const wide = useWide()
  const path = useRouterState({ select: (s) => s.location.pathname })
  // Glass keeps the colour it was born on, so the buttons start afresh once the map has really arrived.
  const onMap = useRouterState({ select: (s) => s.resolvedLocation?.pathname === '/map' })
  const day = useApp((s) => s.day)
  const today = useToday((t) => t.today)
  const composing = useApp((s) => s.composing)
  const scrolled = useApp((s) => s.scrolled)
  const lastSticker = useApp((s) => s.lastSticker)
  const [tray, setTray] = useState(false)
  useDayInk(day)
  useEffect(() => (connect(me.id), () => disconnect()), [me.id])
  useEffect(() => setSounds(me.settings.sounds), [me.settings.sounds])
  // Going somewhere else (the back button, a notification) puts the new post away.
  useEffect(() => useApp.getState().set({ composing: false }), [path])
  // The home screen's “New post”.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('new')) return
    useApp.getState().set({ composing: true })
    void go({ to: '/', replace: true })
  }, [])
  const dark = useDark(me.settings.theme)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.motion = me.settings.motion
    return () => void (delete document.documentElement.dataset.theme)
  }, [dark, me.settings.motion])

  const onDay = path === '/' || path.startsWith('/d/') || path.startsWith('/p/') || path === '/find' || path === '/activity'
  const reading = path.startsWith('/p/')
  const place = onDay ? 'day' : path.startsWith('/map') ? 'map' : path.startsWith('/chats') ? 'chats' : path.startsWith('/u/') || path.startsWith('/settings') || path === '/credits' || path === '/admin' ? 'you' : 'day'
  // In a conversation on a phone the keyboard needs the room.
  const bare = reading || path === '/find' || (!wide && /^\/chats\/./.test(path))
  useEffect(() => setTray(false), [path])

  const tab = (value: string) => {
    if (value === 'day') {
      if (onDay) useApp.getState().turnTo(today)
      return void go({ to: '/' })
    }
    if (value === 'map') return void go({ to: '/map' })
    if (value === 'chats') return void go({ to: '/chats' })
    void go({ to: '/u/$username', params: { username: me.username } })
  }
  return (
    <div className="fixed inset-0 overflow-hidden" data-place={place}>
      {onDay && <DayScreen />}
      {children}
      <AnimatePresence>{reading && <PostScreen key={path} id={path.slice(3)} />}</AnimatePresence>

      {!bare && (onDay || place === 'map') && (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 pt-5 min-[900px]:px-8 min-[900px]:pt-6" style={{ color: onDay ? 'var(--day-ink)' : 'var(--ink)' }}>
          <button type="button" aria-label="2027, today" onClick={() => tab('day')} className={cn('pointer-events-auto transition duration-300 active:scale-95', onDay && !wide && scrolled && 'pointer-events-none -translate-y-16 opacity-0')}>
            <Wordmark size={wide ? 42 : 34} />
          </button>
          <div className="pointer-events-auto flex gap-2.5">
            <GlassButton size="md" className="w-10 !px-0" key={onMap ? 'find-map' : 'find'} aria-label="Search" icon={<Search strokeWidth={2.8} />} onClick={() => go({ to: '/find' })} />
            <span className="relative">
              <GlassButton key={onMap ? 'news-map' : 'news'} size="md" className="w-10 !px-0" aria-label={me.unread.activity ? `Activity, ${me.unread.activity} new` : 'Activity'} icon={<Bell strokeWidth={2.8} />} onClick={() => go({ to: '/activity' })} />
              <Count n={me.unread.activity} />
            </span>
          </div>
        </header>
      )}

      {!bare && (
        <nav className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-center gap-2.5 px-3 pb-[max(14px,env(safe-area-inset-bottom))] min-[900px]:pb-7">
          {wide && onDay && (
            <div className="pointer-events-auto mb-1.5">
              <GlassButton size="lg" className="w-12 !px-0" aria-label="Stickers" aria-expanded={tray} icon={<StickerArt id={lastSticker} size={34} style={{ filter: 'none' }} />} onClick={() => setTray((t) => !t)} />
            </div>
          )}
          <div className="pointer-events-auto relative min-w-0">
            <GlassTabBar
              aria-label="2027"
              items={[
                { value: 'day', label: 'Today', icon: <DayIcon number={dateNumber(today)} /> },
                { value: 'map', label: 'Map', icon: <MapIcon /> },
                { value: 'chats', label: 'Chats', icon: <ChatIcon /> },
                { value: 'you', label: 'You', icon: <Face face={me.face} photo={me.photo} size={28} still /> },
              ]}
              value={place}
              onValueChange={tab}
              className="w-[min(348px,calc(100vw-92px))]"
              style={{ '--tab-bar-accent': 'var(--ink)' } as React.CSSProperties}
            />
            <span className="pointer-events-none absolute top-1.5 left-[62.5%] translate-x-3"><Count n={me.unread.chats} /></span>
          </div>
          <div className="pointer-events-auto mb-1.5">
            <GlassButton size="lg" material="tinted" className="w-12 bg-ink !px-0 text-paper" aria-label="New post" icon={<Plus strokeWidth={3.4} />} onClick={() => useApp.getState().set({ composing: true })} />
          </div>
        </nav>
      )}
      <AnimatePresence>{path === '/find' && <FindScreen key="find" />}</AnimatePresence>
      <AnimatePresence>{path === '/activity' && <ActivityPanel key="activity" />}</AnimatePresence>
      <AnimatePresence>{composing && <Composer key="compose" />}</AnimatePresence>
      <AnimatePresence>{tray && onDay && <StickerTray key="tray" className="bottom-[112px]" onClose={() => setTray(false)} />}</AnimatePresence>
      <Boops />
    </div>
  )
}
