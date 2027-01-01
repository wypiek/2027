import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import type { Settings } from '@shared/types'
import { announce } from '@/app/announce'
import { disconnect } from '@/app/live'
import { setMe, useMe } from '@/app/useMe'
import { Switch } from '@/components/analog-ui/registry/components/analog/Switch'
import { AnalogLightingProvider } from '@/components/analog-ui/registry/hooks/use-analog-lighting'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { api, keys, queries } from '@/lib/api'
import { canPush, pushing, startPush, stopPush } from '@/lib/push'
import { sound } from '@/lib/sound'
import { ago } from '@/lib/time'
import { Befriend } from '@/ui/Befriend'
import { Face } from '@/ui/Face'

const THEMES = [{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }] as const
const GHOST = [{ value: 'ghost', label: 'Ghost' }, { value: 'fuzzy', label: 'Roughly' }, { value: 'live', label: 'Live' }] as const

const Line = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
    <div className="min-w-0 flex-1 basis-[240px]">
      <h2 className="loud text-[22px]">{title}</h2>
      {text && <p className="max-w-[44ch] pt-1.5 text-[16px] leading-snug text-quiet">{text}</p>}
    </div>
    {children}
  </div>
)
const Flip = ({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) => (
  <span className="analog shrink-0"><Switch aria-label={label} checked={on} onCheckedChange={(v) => (sound.tick(), onChange(v))} /></span>
)
const field = 'w-full rounded-[1.3rem] bg-soft px-5 py-3.5 text-[17px] outline-none'
const device = (agent: string) => {
  const system = /iPhone|iPad/.test(agent) ? 'iPhone' : /Android/.test(agent) ? 'Android' : /Mac/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : 'Somewhere'
  const app = /Edg\//.test(agent) ? 'Edge' : /Firefox/.test(agent) ? 'Firefox' : /Chrome/.test(agent) ? 'Chrome' : /Safari/.test(agent) ? 'Safari' : 'a browser'
  return `${app} on ${system}`
}

export function SettingsScreen() {
  const me = useMe()
  const go = useNavigate()
  const s = me.settings
  const [push, setPush] = useState(false)
  const [now, setNow] = useState('')
  const [next, setNext] = useState('')
  const [leaving, setLeaving] = useState(false)
  const [sure, setSure] = useState('')
  const { data: devices } = useQuery({ queryKey: ['devices'], queryFn: api.devices })
  const { data: blocked } = useQuery({ queryKey: ['blocked'], queryFn: api.blocked })
  useEffect(() => void pushing().then(setPush), [])
  const change = (part: Partial<Settings>) => {
    setMe((m) => ({ ...m, settings: { ...m.settings, ...part } }))
    void api.change({ settings: part }).catch(announce.oops)
  }
  const out = () => {
    disconnect()
    queries.clear()
    queries.setQueryData(keys.me, null)
    void go({ to: '/' })
  }
  return (
    <div className="no-bar absolute inset-0 overflow-y-auto">
      <div aria-hidden className="fixed inset-0 -z-10 bg-paper" />
      <div className="mx-auto flex max-w-[1180px] flex-col gap-10 px-6 pt-8 pb-40 min-[900px]:flex-row min-[900px]:gap-20 min-[900px]:px-10 min-[900px]:pt-14">
        <header className="flex items-start justify-between min-[900px]:sticky min-[900px]:top-14 min-[900px]:h-fit min-[900px]:w-[340px] min-[900px]:flex-col min-[900px]:gap-8">
          <h1 className="shout text-[clamp(44px,5vw,66px)]">Settings</h1>
          <GlassButton size="lg" className="w-12 !px-0" aria-label="Back to your profile" icon={<ArrowLeft strokeWidth={3.2} />} onClick={() => go({ to: '/u/$username', params: { username: me.username } })} />
        </header>
        <AnalogLightingProvider interactiveLighting>
          <div className="flex min-w-0 flex-1 flex-col gap-11">
            <Line title="Lights" text="Talking, people and settings go dark. The day always wears its own colour."><GlassTabs options={THEMES} value={s.theme} onValueChange={(theme: Settings['theme']) => change({ theme })} aria-label="Lights" /></Line>
            <Line title="Sounds" text="The click of the dial, the smack of a sticker."><Flip label="Sounds" on={s.sounds} onChange={(sounds) => change({ sounds })} /></Line>
            <Line title="Calm" text="Everything still works, it just stops bouncing."><Flip label="Calm" on={s.motion === 'calm'} onChange={(calm) => change({ motion: calm ? 'calm' : 'full' })} /></Line>
            <Line title="On the map" text="Ghost hides you. Roughly puts you within a few streets. Live is exactly where you are."><GlassTabs options={GHOST} value={s.ghost} onValueChange={(ghost: Settings['ghost']) => change({ ghost })} aria-label="On the map" /></Line>
            <Line title="Notifications" text={canPush ? 'Messages, stickers, boops, and capsules as they open, on this device.' : 'This browser can’t do notifications. On an iPhone, add 2027 to your home screen first.'}>
              {canPush && <Flip label="Notifications" on={push} onChange={(on) => void (on ? startPush().then((ok) => (setPush(ok), !ok && announce.done('Notifications are off', 'Allow them for 2027 in your browser.'))) : stopPush().then(() => setPush(false))).catch(announce.oops)} />}
            </Line>

            <div className="flex flex-col gap-4">
              <Line title="Password" />
              <form className="flex max-w-[460px] flex-col gap-2.5" onSubmit={(e) => e.preventDefault()}>
                <input type="text" autoComplete="username" value={me.username} readOnly hidden />
                <input type="password" autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} placeholder="The one you have" aria-label="Current password" className={field} />
                <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="A new one, 8 characters or more" aria-label="New password" className={field} />
                <div className="pt-1.5"><GlassActionButton size="lg" material="tinted" className="bg-ink text-paper" disabled={!now || next.length < 8} successLabel="Changed" resetAfter={1800} onAction={() => api.password(now, next).then(() => (setNow(''), setNext(''), void queries.invalidateQueries({ queryKey: ['devices'] })))} onActionError={announce.oops}>Change it</GlassActionButton></div>
              </form>
            </div>

            <div className="flex flex-col gap-4">
              <Line title="Where you’re signed in" />
              <ul className="flex flex-col gap-3">
                {devices?.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-4 text-[17px]">
                    <span>{device(d.agent)}<span className="text-quiet">{d.here ? ', this one' : `, ${ago(d.seenAt) === 'now' ? 'just now' : `${ago(d.seenAt)} ago`}`}</span></span>
                    {!d.here && <button type="button" className="say rounded-full bg-soft px-4 py-2 text-[15px]" onClick={() => void api.dropDevice(d.id).then(() => queries.invalidateQueries({ queryKey: ['devices'] }), announce.oops)}>Sign out</button>}
                  </li>
                ))}
              </ul>
            </div>

            {blocked && blocked.length > 0 && (
              <div className="flex flex-col gap-4">
                <Line title="Blocked" />
                {blocked.map((p) => <div key={p.id} className="flex items-center gap-4"><Face face={p.face} photo={p.photo} size={48} /><span className="say flex-1 text-[17px]">{p.name}</span><Befriend person={p} relation="blocked" size="md" onChange={() => void queries.invalidateQueries({ queryKey: ['blocked'] })} /></div>)}
              </div>
            )}

            {me.role === 'admin' && <Line title="Reports" text="You look after this place."><GlassButton size="lg" onClick={() => go({ to: '/admin' })}>Open</GlassButton></Line>}
            <Line title="Made with" text="Liquid Glass by Bilal Gursen, Analog UI by TechSquidTV, Google Sans Flex, and maps by OpenFreeMap and OpenStreetMap."><Link to="/credits" className="say rounded-full bg-soft px-5 py-3 text-[16px]">Credits</Link></Line>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <GlassButton size="lg" material="tinted" className="bg-ink text-paper" onClick={() => api.logout().then(out, announce.oops)}>Log out</GlassButton>
              <GlassButton size="lg" onClick={() => setLeaving(true)}>Delete account</GlassButton>
            </div>
          </div>
        </AnalogLightingProvider>
      </div>
      <GlassDialog alert open={leaving} onOpenChange={setLeaving}>
        <GlassDialogContent className="w-[min(92vw,400px)]">
          <GlassDialogTitle>Delete everything?</GlassDialogTitle>
          <GlassDialogDescription>Your posts, stickers, messages and sealed capsules go now, and nobody can bring them back.</GlassDialogDescription>
          <input type="password" autoComplete="current-password" value={sure} onChange={(e) => setSure(e.target.value)} placeholder="Your password" aria-label="Your password" className="my-3 w-full rounded-2xl bg-ink/8 px-4 py-3 text-[16px] outline-none" />
          <GlassDialogFooter>
            <GlassDialogClose>Keep it</GlassDialogClose>
            <GlassDialogClose variant="destructive" disabled={!sure} onClick={() => void api.leave(sure).then(out, announce.oops)}>Delete</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
