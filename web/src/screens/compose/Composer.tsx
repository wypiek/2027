import { CalendarClock, Globe, ImagePlus, MapPin, Plus, Users, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { addDays, localDay, TONES, toneByName } from '@shared/days'
import type { PostKind } from '@shared/types'
import { announce } from '@/app/announce'
import { useApp, useToday } from '@/app/store'
import { useMe } from '@/app/useMe'
import { GlassActionButton, GlassButton, GlassSlideToConfirm, GlassTabs } from '@/components/liquid-glass'
import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { api, type NewPost, queries } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useWide } from '@/lib/hooks'
import { useRecorder } from '@/lib/recorder'
import { buzz, sound } from '@/lib/sound'
import { dayName } from '@/lib/time'
import { FitArea } from '@/ui/FitArea'
import { Recorder } from './Recorder'

const KINDS = [{ value: 'photo', label: 'Photo' }, { value: 'words', label: 'Words' }, { value: 'voice', label: 'Voice' }, { value: 'poll', label: 'Poll' }] as const
const ASK: Record<'words' | 'poll', string[]> = {
  words: ['say it big', 'what happened then', 'ok so', 'confess something small'],
  poll: ['who’s right', 'settle this', 'be honest'],
}
type Shot = { key: number; url: string; id: Promise<string>; ready: boolean }

/** Takes the whole screen in the colour you picked: what you see is the post. */
export function Composer() {
  const me = useMe()
  const wide = useWide()
  const { day, scope, set, turnTo } = useApp()
  const today = useToday((t) => t.today)
  const [kind, setKind] = useState<PostKind>('words')
  const [text, setText] = useState('')
  const [tone, setTone] = useState(me.face.color)
  const [shots, setShots] = useState<Shot[]>([])
  const [answers, setAnswers] = useState(['', ''])
  const [audience, setAudience] = useState<'friends' | 'everyone'>(scope)
  const [place, setPlace] = useState('')
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  // Written while looking at a day to come, it is for that day.
  const [opens, setOpens] = useState<string | null>(day > today ? `${day}T09:00` : null)
  const [ask] = useState(() => Math.floor(Math.random() * 12))
  const [dropping, setDropping] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const recorder = useRecorder()
  const ink = toneByName(tone)
  const close = () => set({ composing: false })

  const addPhotos = (files: Iterable<File>) => {
    const pictures = [...files].filter((f) => f.type.startsWith('image/')).slice(0, 6 - shots.length)
    if (!pictures.length) return
    setKind('photo')
    setShots((s) => [
      ...s,
      ...pictures.map((f) => {
        const key = Math.random()
        const id = api.image(f).then((m) => m.id)
        id.then(() => setShots((now) => now.map((x) => (x.key === key ? { ...x, ready: true } : x))), (error) => (announce.oops(error), setShots((now) => now.filter((x) => x.key !== key))))
        return { key, url: URL.createObjectURL(f), id, ready: false }
      }),
    ])
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => e.clipboardData?.files.length && addPhotos(e.clipboardData.files)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role=dialog][data-open], [data-popover-open]') && close()
    addEventListener('paste', paste)
    addEventListener('keydown', key)
    return () => (removeEventListener('paste', paste), removeEventListener('keydown', key))
  })

  const filled = answers.map((a) => a.trim()).filter(Boolean)
  const ready = kind === 'photo' ? shots.length > 0 : kind === 'voice' ? Boolean(recorder.take) : kind === 'poll' ? Boolean(text.trim()) && filled.length > 1 : Boolean(text.trim())

  const publish = async () => {
    let mediaIds: string[] = []
    if (kind === 'photo') mediaIds = await Promise.all(shots.map((s) => s.id))
    if (kind === 'voice') mediaIds = [(await api.audio(recorder.take!.blob, recorder.take!.duration, recorder.take!.peaks)).id]
    const post: NewPost = {
      kind, body: text, tone, mediaIds, audience,
      day: opens ? opens.slice(0, 10) : localDay(),
      place: place.trim() ? { name: place, lat: pin?.lat ?? null, lng: pin?.lng ?? null } : null,
      options: kind === 'poll' ? filled : undefined,
      opensAt: opens ? new Date(opens).toISOString() : null,
    }
    const made = await api.publish(post)
    if (opens) sound.seal()
    else sound.send()
    buzz([10, 30, 20])
    await queries.invalidateQueries({ queryKey: ['day', made.day] })
    void queries.invalidateQueries({ queryKey: ['calendar'] })
    void queries.invalidateQueries({ queryKey: ['profile'] })
    return made.day
  }
  const finish = (on: string) => {
    turnTo(on)
    setTimeout(close, 620)
  }

  const fields: Record<PostKind, ReactNode> = {
    words: <FitArea autoFocus value={text} onChange={setText} maxLength={600} label="Your words" placeholder={ASK.words[ask % ASK.words.length]} className="loud" max={wide ? 210 : 104} />,
    photo: shots.length ? (
      <div className="flex min-h-0 w-full flex-1 flex-col gap-5">
        <div className="no-bar flex min-h-0 flex-1 snap-x items-center gap-4 overflow-x-auto">
          <AnimatePresence mode="popLayout">
            {shots.map((s) => (
              <motion.div key={s.key} layout initial={{ scale: 0.6, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.6, opacity: 0 }} className="relative m-auto h-full max-h-full shrink-0 snap-center">
                <img src={s.url} alt="" className={cn('h-full max-w-[86vw] rounded-[2.25rem] object-contain transition-opacity', !s.ready && 'opacity-60')} />
                <button type="button" aria-label="Remove photo" onClick={() => setShots((now) => now.filter((x) => x !== s))} className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black text-white transition-transform hover:scale-110 active:scale-90"><X size={19} strokeWidth={3.4} /></button>
              </motion.div>
            ))}
          </AnimatePresence>
          {shots.length < 6 && <button type="button" aria-label="Add another photo" onClick={() => file.current?.click()} className="grid size-20 shrink-0 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95" style={{ background: 'color-mix(in oklab, currentColor 14%, transparent)' }}><Plus size={30} strokeWidth={3.4} /></button>}
        </div>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder="say something about it" aria-label="Caption" className="loud w-full shrink-0 bg-transparent text-center text-[clamp(24px,3.4vw,44px)] outline-none" />
      </div>
    ) : (
      <button type="button" onClick={() => file.current?.click()} className={cn('group flex flex-1 flex-col items-center justify-center gap-7 transition-transform duration-300 ease-pop', dropping && 'scale-105')}>
        <span className="grid size-36 place-items-center rounded-full transition-transform duration-300 ease-pop group-hover:scale-110 group-hover:-rotate-6" style={{ background: ink.num, color: ink.bg }}><ImagePlus size={62} strokeWidth={2.6} /></span>
        <span className="loud text-[clamp(34px,6vw,84px)]">{dropping ? 'let go' : 'pick a photo'}</span>
        <span className="say text-[17px] opacity-70">{wide ? 'or drop one anywhere, or paste it' : 'up to six'}</span>
      </button>
    ),
    voice: (
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-8">
        <Recorder recorder={recorder} />
        {recorder.take && <input value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder="what is this" aria-label="Title" className="loud w-full bg-transparent text-center text-[clamp(24px,3.4vw,44px)] outline-none" />}
      </div>
    ),
    poll: (
      <div className="flex min-h-0 w-full flex-1 flex-col gap-6">
        <FitArea autoFocus value={text} onChange={setText} maxLength={200} label="Question" placeholder={ASK.poll[ask % ASK.poll.length]} className="loud" max={wide ? 150 : 80} />
        <div className="mx-auto flex w-full max-w-[720px] shrink-0 flex-col gap-2.5">
          {answers.map((a, i) => (
            <motion.div layout="position" key={i} initial={i > 1 ? { opacity: 0, y: 20 } : false} animate={{ opacity: 1, y: 0 }} className="flex h-14 items-center rounded-full pr-2 pl-6" style={{ background: 'color-mix(in oklab, currentColor 13%, transparent)' }}>
              <input value={a} onChange={(e) => setAnswers((all) => all.map((x, n) => (n === i ? e.target.value : x)))} maxLength={60} placeholder={['this', 'that', 'the other', 'none of it'][i]} aria-label={`Answer ${i + 1}`} className="say min-w-0 flex-1 bg-transparent text-[19px] outline-none" />
              {answers.length > 2 && <button type="button" aria-label="Remove answer" onClick={() => setAnswers((all) => all.filter((_, n) => n !== i))} className="grid size-10 place-items-center rounded-full opacity-60 hover:opacity-100"><X size={18} strokeWidth={3.4} /></button>}
            </motion.div>
          ))}
          {answers.length < 4 && <button type="button" onClick={() => setAnswers((all) => [...all, ''])} className="say flex h-11 items-center justify-center gap-2 text-[16px] opacity-70 hover:opacity-100"><Plus size={18} strokeWidth={3.4} />Another answer</button>}
        </div>
      </div>
    ),
  }
  const chip = 'px-5 text-[16px]'
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="New post"
      className="absolute inset-0 z-50 flex flex-col overflow-hidden"
      style={{ color: ink.ink }}
      initial={{ clipPath: 'circle(0% at calc(50% + 200px) calc(100% - 60px))' }}
      animate={{ clipPath: 'circle(150% at calc(50% + 200px) calc(100% - 60px))' }}
      exit={{ clipPath: 'circle(0% at calc(50% + 200px) calc(100% - 60px))', transition: { duration: 0.38, ease: [0.5, 0, 0.7, 0.4] } }}
      transition={{ duration: 0.6, ease: [0.3, 0.7, 0.2, 1] }}
      onDragOver={(e) => (e.preventDefault(), setDropping(true), setKind('photo'))}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => (e.preventDefault(), setDropping(false), addPhotos(e.dataTransfer.files))}
    >
      <div aria-hidden className="absolute inset-0 transition-[background-color] duration-500" style={{ backgroundColor: ink.bg }} />
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => (addPhotos(e.target.files ?? []), (e.target.value = ''))} />

      <div className="relative flex items-center justify-between gap-2 px-4 pt-5 min-[900px]:px-8 min-[900px]:pt-6">
        <GlassButton size="md" className="w-10 !px-0" aria-label="Close" icon={<X strokeWidth={3.2} />} onClick={close} />
        <GlassTabs options={KINDS} value={kind} onValueChange={(v: PostKind) => (setKind(v), sound.pop())} aria-label="Kind of post" />
        <span className="w-10" />
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={kind} initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="relative flex min-h-0 flex-1 flex-col items-center px-5 py-6 min-[900px]:px-[9vw] min-[900px]:py-8">
          {fields[kind]}
        </motion.div>
      </AnimatePresence>

      <div className="relative flex flex-col items-center gap-4 px-4 pb-[max(18px,env(safe-area-inset-bottom))] min-[900px]:pb-7">
        {!(kind === 'photo' && !shots.length) && (
          <div role="radiogroup" aria-label="Colour" className="no-bar flex max-w-full items-center gap-2 overflow-x-auto px-2 py-2">
            {TONES.map((t) => (
              <button key={t.name} type="button" role="radio" aria-checked={tone === t.name} aria-label={t.name} onClick={() => (setTone(t.name), sound.tick())} className="grid size-9 shrink-0 place-items-center rounded-full transition-transform duration-200 ease-pop hover:scale-115 active:scale-90" style={{ background: t.bg, boxShadow: `0 0 0 ${tone === t.name ? 4 : 2}px ${tone === t.name ? ink.ink : 'color-mix(in oklab, currentColor 25%, transparent)'}` }}>
                <span className="size-3 rounded-full" style={{ background: t.num }} />
              </button>
            ))}
          </div>
        )}
        <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
          <GlassButton size="lg" className={chip} icon={audience === 'friends' ? <Users strokeWidth={2.8} /> : <Globe strokeWidth={2.8} />} iconPosition="start" onClick={() => setAudience((a) => (a === 'friends' ? 'everyone' : 'friends'))} aria-label={`Who can see it: ${audience}`}>{audience === 'friends' ? 'Friends' : 'Everyone'}</GlassButton>
          <GlassPopover>
            <GlassPopoverTrigger className={chip}><MapPin size={18} strokeWidth={2.8} />{place.trim() || 'Place'}</GlassPopoverTrigger>
            <GlassPopoverContent over="edge" side="top" className="w-[min(92vw,340px)]">
              <GlassPopoverTitle>Where was this?</GlassPopoverTitle>
              <div className="flex flex-col gap-2.5 py-3">
                <GlassInput value={place} onValueChange={(v) => setPlace(v)} maxLength={40} placeholder="the good bakery" aria-label="Place" className="w-full" />
                <button type="button" aria-pressed={Boolean(pin)} className={cn('say rounded-full px-4 py-2.5 text-[15px] transition-colors', pin ? 'bg-ink text-paper' : 'bg-ink/8')} onClick={() => (pin ? setPin(null) : navigator.geolocation?.getCurrentPosition((p) => setPin({ lat: p.coords.latitude, lng: p.coords.longitude }), () => announce.done('We couldn’t find you', 'Location is off for 2027 in this browser.')))}>{pin ? 'Pinned to the map' : 'Pin it to the map here'}</button>
              </div>
              <GlassPopoverClose variant="solid">Done</GlassPopoverClose>
            </GlassPopoverContent>
          </GlassPopover>
          <GlassPopover>
            <GlassPopoverTrigger className={chip}><CalendarClock size={18} strokeWidth={2.8} />{opens ? `Opens ${dayName(opens.slice(0, 10), today).replace('Tomorrow', 'tomorrow').replace('Today', 'today')}` : 'Now'}</GlassPopoverTrigger>
            <GlassPopoverContent over="edge" side="top" className="w-auto">
              <GlassPopoverTitle>When does it open?</GlassPopoverTitle>
              <div className="py-2"><GlassDateReel value={opens ?? `${addDays(today, 1)}T09:00`} onValueChange={(v) => v && setOpens(v.slice(0, 16))} min={`${today}T00:00`} max={`${addDays(today, 365 * 5)}T23:55`} minuteStep={5} aria-label="Opens at" /></div>
              <div className="flex gap-2.5">
                <GlassPopoverClose onClick={() => setOpens(null)}>Now</GlassPopoverClose>
                <GlassPopoverClose variant="solid" onClick={() => setOpens((o) => o ?? `${addDays(today, 1)}T09:00`)}>Seal it until then</GlassPopoverClose>
              </div>
            </GlassPopoverContent>
          </GlassPopover>
          {opens ? (
            <div className="w-[min(92vw,300px)]"><GlassSlideToConfirm key="seal" size="md" disabled={!ready} pendingLabel="Sealing" successLabel="Sealed" errorLabel="That didn’t seal. Slide again" onConfirm={() => publish().then(finish)} onConfirmError={announce.oops}>Slide to seal it</GlassSlideToConfirm></div>
          ) : (
            <GlassActionButton size="lg" material="tinted" disabled={!ready} className="bg-black text-white" pendingLabel="Posting" successLabel="Posted" onAction={() => publish().then(finish)} onActionError={announce.oops}>Post</GlassActionButton>
          )}
        </div>
      </div>
    </motion.div>
  )
}
