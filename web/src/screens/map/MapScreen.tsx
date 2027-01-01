import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { BatteryCharging, BatteryMedium, MessageCircle, LocateFixed, X } from 'lucide-react'
import { type Map as MapView, Marker } from 'maplibre-gl'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { toneByName } from '@shared/days'
import type { GhostMode, MapPost, Spot } from '@shared/types'
import { announce } from '@/app/announce'
import { useApp } from '@/app/store'
import { setMe, useMe } from '@/app/useMe'
import { RotarySwitch } from '@/components/analog-ui/registry/components/analog/RotarySwitch'
import { AnalogLightingProvider } from '@/components/analog-ui/registry/hooks/use-analog-lighting'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { api, keys, queries } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useWide } from '@/lib/hooks'
import { sound } from '@/lib/sound'
import { useDark } from '@/lib/theme'
import { ago } from '@/lib/time'
import { Face } from '@/ui/Face'
import { mapStyle } from './style'

maplibregl.setWorkerUrl(workerUrl)

/** React drawn into a marker, so that the faces on the map are the same living faces as anywhere. */
function Pin({ map, lng, lat, z, children }: { map: MapView; lng: number; lat: number; z: number; children: ReactNode }) {
  const [el] = useState(() => document.createElement('div'))
  const marker = useRef<Marker | null>(null)
  useEffect(() => {
    const m = (marker.current = new Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(map))
    // What is inside says what it is; the marker around it is nothing of its own.
    for (const name of ['role', 'aria-label', 'tabindex']) el.removeAttribute(name)
    return () => void m.remove()
  }, [map, el])
  useEffect(() => void marker.current?.setLngLat([lng, lat]), [lng, lat])
  useEffect(() => void (el.style.zIndex = String(z)), [el, z])
  return createPortal(children, el)
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180))
const far = (d: number) => (d < 0.15 ? 'right here' : d < 1 ? `${Math.round(d * 10) * 100} m away` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km away`)

const MODES: { mode: GhostMode; label: string; means: string }[] = [
  { mode: 'ghost', label: 'Ghost', means: 'Nobody sees where you are' },
  { mode: 'fuzzy', label: 'Roughly', means: 'Friends see your part of town' },
  { mode: 'live', label: 'Live', means: 'Friends see you, right there' },
]

/** Who can see you is a switch you can feel, because it ought to be. */
function GhostSwitch({ mode, onChange, small }: { mode: GhostMode; onChange: (mode: GhostMode) => void; small?: boolean }) {
  const at = MODES.findIndex((m) => m.mode === mode)
  return (
    <GlassCard live className={cn('flex items-center gap-4 rounded-[2rem]', small ? 'p-3' : 'p-4 pr-6')}>
      <AnalogLightingProvider interactiveLighting>
        <div className="analog size-[92px]">
          <RotarySwitch aria-label="Who sees you on the map" min={0} max={2} startAngle={-60} sweepAngle={120} showMarks={false} value={at} onValueChange={(v) => (sound.tick(), onChange(MODES[v].mode))} style={{ width: 92, height: 92 }} />
        </div>
      </AnalogLightingProvider>
      {!small && (
        <div className="w-[150px]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={mode} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -16, opacity: 0, transition: { duration: 0.1 } }}>
              <p className="loud text-[24px]">{MODES[at].label}</p>
              <p className="say pt-1.5 text-[14px] leading-tight opacity-70">{MODES[at].means}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </GlassCard>
  )
}

const ROOM = 84

/** Friends in one place budge up until every face can be seen. Each keeps a dot where they really are. */
function useElbowRoom(map: MapView | null, data?: { spots: Spot[]; posts: MapPost[] }) {
  const [room, setRoom] = useState<{ off: Record<string, { x: number; y: number }>; near: boolean }>({ off: {}, near: false })
  useEffect(() => {
    if (!map || !data) return
    const spread = () => {
      const all = [...data.spots.map((s) => ({ id: s.person.id, lng: s.lng, lat: s.lat })), ...data.posts].map((s, i) => {
        const at = map.project([s.lng, s.lat])
        // A hair apart to begin with, so that two in the very same place know which way to go.
        return { id: s.id, at, x: at.x + Math.cos(i * 2.4), y: at.y + Math.sin(i * 2.4) }
      })
      for (let round = 0; round < 60; round++)
        for (const a of all)
          for (const b of all) {
            if (a === b) continue
            const dx = b.x - a.x
            const dy = (b.y - a.y) * 0.8
            const gap = Math.hypot(dx, dy) || 0.01
            if (gap >= ROOM) continue
            const push = (ROOM - gap) / 4
            a.x -= (dx / gap) * push
            a.y -= (dy / gap) * push
            b.x += (dx / gap) * push
            b.y += (dy / gap) * push
          }
      setRoom({ off: Object.fromEntries(all.map((p) => [p.id, { x: Math.round(p.x - p.at.x), y: Math.round(p.y - p.at.y) }])), near: map.getZoom() > 12.6 })
    }
    spread()
    map.on('zoomend', spread)
    return () => void map.off('zoomend', spread)
  }, [map, data])
  return room
}

/** Keeps your own dot up to date for as long as the map is open and you are not a ghost. */
function useWhereIAm(ghost: GhostMode) {
  useEffect(() => {
    if (ghost === 'ghost' || !navigator.geolocation) return
    let last = 0
    const watch = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - last < 20_000) return
      last = Date.now()
      const battery = await (navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> }).getBattery?.().catch(() => null)
      const spot = await api.spot({ lat: p.coords.latitude, lng: p.coords.longitude, battery: battery?.level ?? null, charging: battery?.charging ?? false }).catch(() => null)
      if (spot) queries.setQueryData<{ spots: Spot[]; posts: MapPost[] }>(keys.map, (map) => map && { ...map, spots: [...map.spots.filter((s) => s.person.id !== spot.person.id), spot] })
    }, () => {}, { enableHighAccuracy: ghost === 'live', maximumAge: 30_000 })
    return () => navigator.geolocation.clearWatch(watch)
  }, [ghost])
}

export function MapScreen() {
  const me = useMe()
  const go = useNavigate()
  const wide = useWide()
  const dark = useDark(me.settings.theme)
  const box = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapView | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const online = useApp((s) => s.online)
  const { data } = useQuery({ queryKey: keys.map, queryFn: api.map, refetchInterval: 60_000 })
  useWhereIAm(me.settings.ghost)
  const mine = data?.spots.find((s) => s.person.id === me.id)
  const friend = data?.spots.find((s) => s.person.id === picked)

  useEffect(() => {
    if (!box.current) return
    const m = new maplibregl.Map({
      container: box.current, style: mapStyle(dark), center: [-73.975, 40.708], zoom: 11, attributionControl: false, pitchWithRotate: false, dragRotate: false,
      // The glass floating over the map reads its pixels.
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
    })
    m.touchZoomRotate.disableRotation()
    m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left')
    // On a phone the credit folds itself up after a moment. The little “i” keeps it a tap away.
    const fold = innerWidth < 900 ? setTimeout(() => box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 5000) : 0
    setMap(m)
    if (import.meta.env.DEV) Object.assign(window, { map2027: m })
    m.on('click', () => setPicked(null))
    return () => (clearTimeout(fold), setMap(null), m.remove())
  }, [dark])
  // Starts with everybody near you in view.
  const framed = useRef(false)
  useEffect(() => {
    if (!map || !data || framed.current) return
    framed.current = true
    const all = data.spots.length ? data.spots : data.posts
    if (!all.length) return
    const near = mine ? all.filter((s) => km(mine, s) < 8) : all
    const bounds = new maplibregl.LngLatBounds()
    for (const s of near.length > 1 ? near : all) bounds.extend([s.lng, s.lat])
    map.fitBounds(bounds, { padding: wide ? { top: 150, bottom: 190, left: 140, right: 140 } : { top: 150, bottom: 260, left: 60, right: 60 }, maxZoom: 15, duration: 0 })
  }, [map, data, wide, mine])
  const flyTo = (s: { lat: number; lng: number }) => map?.flyTo({ center: [s.lng, s.lat], zoom: Math.max(map.getZoom(), 14.2), speed: 1.5, curve: 1.3 })
  const { off, near } = useElbowRoom(map, data)
  const setGhost = (ghost: GhostMode) => {
    setMe((m) => ({ ...m, settings: { ...m.settings, ghost } }))
    api.ghost(ghost).then(() => void queries.invalidateQueries({ queryKey: keys.map }), announce.oops)
    if (ghost !== 'ghost') navigator.geolocation?.getCurrentPosition(() => {}, () => announce.done('We can’t see where you are', 'Location is off for 2027 in this browser.'))
  }
  const message = (id: string) => api.openChat([id]).then((c) => go({ to: '/chats/$id', params: { id: c.id } }), announce.oops)
  return (
    <div className="absolute inset-0">
      <div ref={box} className="!absolute inset-0 ![font:inherit] [&_.maplibregl-ctrl-top-left]:top-20 [&_.maplibregl-ctrl-top-left]:left-5 [&_.maplibregl-ctrl-attrib]:!rounded-full" />
      {map && data?.posts.map((p) => (
        <Pin key={p.id} map={map} lat={p.lat} lng={p.lng} z={1}>
          <motion.button type="button" initial={{ scale: 0 }} animate={{ scale: 1, x: off[p.id]?.x ?? 0, y: off[p.id]?.y ?? 0 }} transition={{ type: 'spring', stiffness: 320, damping: 17 }} whileHover={{ scale: 1.16, rotate: 0 }} style={{ originY: 1, rotate: (p.id.charCodeAt(p.id.length - 1) % 15) - 7 }} onClick={(e) => (e.stopPropagation(), void go({ to: '/p/$id', params: { id: p.id } }))} aria-label={`Post by ${p.author.name} at ${p.place}`} className="relative block size-[62px] overflow-hidden rounded-[1.15rem] border-[4px] border-white" >
            {p.cover ? <img src={p.cover} alt="" className="size-full object-cover" /> : <span className="block size-full" style={{ background: toneByName(p.tone).bg }} />}
          </motion.button>
        </Pin>
      ))}
      {map && data?.spots.map((s, i) => (
        <Pin key={s.person.id} map={map} lat={s.lat} lng={s.lng} z={picked === s.person.id ? 50 : 10 + i}>
          <span aria-hidden className="absolute bottom-0 left-1/2 size-3 -translate-x-1/2 translate-y-1/2 rounded-full border-[2.5px] border-white" style={{ background: toneByName(s.person.face.color).bg }} />
          {s.fuzzy && <span aria-hidden className="absolute bottom-0 left-1/2 size-36 -translate-x-1/2 translate-y-1/2 rounded-full" style={{ background: toneByName(s.person.face.color).bg, opacity: 0.2 }} />}
          <motion.button
            type="button"
            initial={{ scale: 0, y: -80 }}
            animate={{ scale: picked === s.person.id ? 1.28 : 1, x: off[s.person.id]?.x ?? 0, y: (off[s.person.id]?.y ?? 0) - 5 }}
            transition={{ type: 'spring', stiffness: 320, damping: 17, delay: picked ? 0 : i * 0.05 }}
            whileHover={{ scale: picked === s.person.id ? 1.28 : 1.12 }}
            whileTap={{ scale: 0.9 }}
            style={{ originY: 1 }}
            onClick={(e) => (e.stopPropagation(), sound.pop(), setPicked(s.person.id), flyTo(s))}
            aria-label={`${s.person.name}, ${s.fuzzy ? 'roughly here' : 'here'}`}
            className="relative flex flex-col items-center"
          >
            <AnimatePresence>
              {s.person.status && (near || picked === s.person.id) && <motion.span initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} style={{ originX: 0, originY: 1 }} className="say absolute bottom-full left-1/2 mb-1.5 max-w-[150px] truncate rounded-full rounded-bl-[6px] bg-white px-3 py-1.5 text-[13px] leading-none text-[#0c0c0e]">{s.person.status}</motion.span>}
            </AnimatePresence>
            <Face face={s.person.face} photo={s.person.photo} size={68} looks mood={picked === s.person.id ? 'glee' : undefined} />
            <span className="loud relative -mt-1 rounded-full bg-[#0c0c0e] px-2.5 py-1 text-[13px] leading-none text-white">{s.person.id === me.id ? 'You' : s.person.name.split(' ')[0]}</span>
          </motion.button>
        </Pin>
      ))}

      <div className={cn('absolute z-20', wide ? 'bottom-7 left-8' : 'bottom-[104px] left-3')}><GhostSwitch mode={me.settings.ghost} onChange={setGhost} small={!wide} /></div>
      <div className={cn('absolute right-3 z-20 min-[900px]:right-8', wide ? 'bottom-7' : 'bottom-[104px]')}>
        <AnimatePresence mode="popLayout">
          {friend && friend.person.id !== me.id ? (
            <motion.div key={friend.person.id} initial={{ x: 80, opacity: 0, scale: 0.9 }} animate={{ x: 0, opacity: 1, scale: 1 }} exit={{ x: 80, opacity: 0, transition: { duration: 0.14 } }} transition={{ type: 'spring', stiffness: 380, damping: 27 }}>
              <GlassCard live className="w-[min(calc(100vw-24px),330px)] rounded-[2rem] p-5">
                <div className="flex items-start gap-4">
                  <button type="button" onClick={() => go({ to: '/u/$username', params: { username: friend.person.username } })} aria-label="Profile"><Face face={friend.person.face} photo={friend.person.photo} size={66} looks /></button>
                  <div className="min-w-0 flex-1 pt-1">
                    <p className="loud truncate text-[22px]">{friend.person.name}</p>
                    <p className="say pt-1 text-[15px] opacity-75">{mine ? far(km(mine, friend)) : friend.fuzzy ? 'around here' : 'here'}{online.has(friend.person.id) && ', online'}</p>
                  </div>
                  <button type="button" aria-label="Close" onClick={() => setPicked(null)} className="grid size-8 place-items-center"><X size={19} strokeWidth={3} /></button>
                </div>
                <p className="say flex items-center gap-2 py-4 text-[15px]">
                  {friend.battery !== null && <span className="flex items-center gap-1.5">{friend.charging ? <BatteryCharging size={21} strokeWidth={2.5} /> : <BatteryMedium size={21} strokeWidth={2.5} />}{Math.round(friend.battery * 100)}%</span>}
                  <span className="opacity-75">there for {ago(friend.since) === 'now' ? 'a moment' : ago(friend.since)}</span>
                </p>
                <div className="flex gap-2.5">
                  <GlassButton size="lg" material="tinted" className="flex-1 bg-ink text-paper" onClick={() => (sound.boop(), void api.boop(friend.person.id).catch(announce.oops))}>Boop</GlassButton>
                  <GlassButton size="lg" className="w-12 !px-0" aria-label={`Message ${friend.person.name}`} icon={<MessageCircle strokeWidth={2.8} />} onClick={() => void message(friend.person.id)} />
                </div>
              </GlassCard>
            </motion.div>
          ) : mine ? (
            <motion.div key="me" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}>
              <GlassButton size="lg" className="w-12 !px-0" aria-label="Find me" icon={<LocateFixed strokeWidth={2.7} />} onClick={() => flyTo(mine)} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}
