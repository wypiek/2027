import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { Camera, Ellipsis, MessageCircle, Pencil, Settings2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { toneByName } from '@shared/days'
import type { Post, Profile } from '@shared/types'
import { announce } from '@/app/announce'
import { useApp } from '@/app/store'
import { setMe, useMe } from '@/app/useMe'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { api, keys, queries, Refused } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useWide } from '@/lib/hooks'
import { sound } from '@/lib/sound'
import { count } from '@/lib/time'
import { Befriend } from '@/ui/Befriend'
import { Face, type Mood } from '@/ui/Face'
import { FaceMaker } from '@/ui/FaceMaker'
import { ReportDialog } from '@/ui/ReportDialog'
import { PostFace, shapeOf, Stickers } from '../day/PostCard'
import { YearField } from './YearField'

const INK = '#0c0c0e'

/** Your own face, name and words, changed where they stand. */
function Edit({ onDone }: { onDone: () => void }) {
  const me = useMe()
  const wide = useWide()
  const file = useRef<HTMLInputElement>(null)
  const [face, setFace] = useState(me.face)
  const [name, setName] = useState(me.name)
  const [bio, setBio] = useState(me.bio)
  const [status, setStatus] = useState(me.status)
  const tone = toneByName(face.color)
  const save = async () => {
    setMe(await api.change({ face, name: name.trim() || me.name, bio, status }))
    void queries.invalidateQueries({ queryKey: ['profile'] })
    setTimeout(onDone, 500)
  }
  const photo = async (f?: File | null) => {
    try {
      setMe(await api.change({ photoId: f ? (await api.image(f)).id : null }))
      void queries.invalidateQueries({ queryKey: ['profile'] })
    } catch (e) {
      announce.oops(e)
    }
  }
  const box = 'w-full rounded-[1.4rem] bg-black/10 px-5 py-3.5 text-[18px] outline-none placeholder:text-current placeholder:opacity-50 focus:bg-black/15'
  return (
    <motion.div data-theme="light" role="dialog" aria-label="Edit profile" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }} className="no-bar fixed inset-0 isolate z-50 overflow-y-auto bg-white" style={{ color: INK }}>
      <div aria-hidden className="fixed inset-0 -z-10 transition-colors duration-500" style={{ background: tone.num }} />
      <div className="mx-auto flex min-h-full max-w-[1120px] flex-col items-center justify-center gap-10 px-5 py-24 min-[900px]:flex-row min-[900px]:gap-16">
        <FaceMaker face={face} onChange={setFace} size={wide ? 250 : 180} className="min-[900px]:flex-1" />
        <div className="flex w-full max-w-[380px] flex-col gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Name" placeholder="Your name" className={cn(box, 'loud text-[26px]')} />
          <input value={status} onChange={(e) => setStatus(e.target.value)} maxLength={60} aria-label="Status" placeholder="What are you up to?" className={box} />
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} rows={3} aria-label="Bio" placeholder="A line about you" className={cn(box, 'resize-none')} />
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void photo(e.target.files?.[0])} />
          <button type="button" onClick={() => (me.photo ? void photo(null) : file.current?.click())} className="say flex items-center gap-2.5 self-start px-2 py-2 text-[16px] opacity-75 hover:opacity-100"><Camera size={20} strokeWidth={2.7} />{me.photo ? 'Take the photo off, back to the face' : 'Use a photo instead'}</button>
          <div className="flex gap-2.5 pt-4">
            <GlassActionButton size="lg" material="tinted" className="bg-[#0c0c0e] text-white" successLabel="Looking good" onAction={save} onActionError={announce.oops}>Save</GlassActionButton>
            <GlassButton size="lg" onClick={onDone}>Cancel</GlassButton>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export function ProfileScreen() {
  const me = useMe()
  const wide = useWide()
  const go = useNavigate()
  const { username = '' } = useParams({ strict: false }) as { username?: string }
  const { data: profile, error } = useQuery({ queryKey: keys.profile(username), queryFn: () => api.profile(username) })
  const { data: posts } = useQuery({ queryKey: [...keys.profile(username), 'posts'], queryFn: () => api.postsBy(username), enabled: Boolean(profile) })
  const online = useApp((s) => s.online)
  const [editing, setEditing] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [mood, setMood] = useState<Mood | undefined>()
  const years = [...new Set([2027, ...Object.keys(profile?.year ?? {}).map((d) => +d.slice(0, 4))])].sort()
  const [chosen, setYear] = useState<number | null>(null)
  // Opens on the newest year with something in it.
  const newest = Object.entries(profile?.year ?? {}).filter(([, e]) => e.posts).map(([d]) => d).sort().at(-1)
  const year = chosen ?? (newest ? +newest.slice(0, 4) : 2027)

  if (error) return (
    <div className="absolute inset-0 grid place-items-center bg-paper p-8 text-center"><p className="loud max-w-[14ch] text-[44px]">{error instanceof Refused ? error.message : 'That didn’t load'}</p></div>
  )
  if (!profile) return <div className="absolute inset-0 bg-paper" />
  const { person, relation } = profile
  const self = relation === 'self'
  const tone = toneByName(person.face.color)
  const boop = () => {
    sound.boop()
    setMood('boop')
    setTimeout(() => setMood('glee'), 420)
    setTimeout(() => setMood(undefined), 1500)
    if (relation === 'friends') void api.boop(person.id).catch(announce.oops)
  }
  const set = (r: Profile['relation']) => queries.setQueryData<Profile>(keys.profile(username), (p) => p && { ...p, relation: r })
  const pickDay = (day: string) => {
    const post = posts?.find((p) => p.day === day)
    void (post ? go({ to: '/p/$id', params: { id: post.id } }) : go({ to: '/d/$day', params: { day } }))
  }
  return (
    <div data-theme="light" className="no-bar absolute inset-0 isolate overflow-y-auto bg-white" style={{ color: INK }}>
      <div aria-hidden className="fixed inset-0 -z-10" style={{ background: tone.num }} />
      <div className="flex min-h-full flex-col min-[900px]:flex-row">
        <div className="flex flex-col items-center px-6 pt-20 text-center min-[900px]:sticky min-[900px]:top-0 min-[900px]:h-dvh min-[900px]:w-[41%] min-[900px]:items-start min-[900px]:justify-center min-[900px]:pt-0 min-[900px]:pb-24 min-[900px]:pl-[5vw] min-[900px]:text-left">
          <motion.button type="button" aria-label={self ? 'Boop yourself' : `Boop ${person.name}`} onClick={boop} initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.86, scaleY: 0.76 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} className="block origin-bottom">
            <Face face={person.face} photo={person.photo} size={wide ? 300 : 210} looks mood={mood} title={`${person.name}’s face`} />
          </motion.button>
          <h1 className="shout max-w-full pt-7 text-[clamp(44px,5.2vw,86px)] break-words">{person.name}</h1>
          <p className="say pt-2.5 text-[17px] opacity-70">@{person.username}{online.has(person.id) && !self ? ', here now' : ''}{person.status && !online.has(person.id) ? `, ${person.status}` : ''}</p>
          {profile.bio && <p className="max-w-[30ch] pt-4 text-[20px] leading-snug text-pretty">{profile.bio}</p>}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-7 min-[900px]:justify-start">
            {self ? (
              <>
                <GlassButton size="lg" material="tinted" className="bg-[#0c0c0e] text-white" icon={<Pencil strokeWidth={2.8} />} iconPosition="start" onClick={() => setEditing(true)}>Edit</GlassButton>
                <GlassButton size="lg" icon={<Settings2 strokeWidth={2.7} />} iconPosition="start" onClick={() => go({ to: '/settings' })}>Settings</GlassButton>
              </>
            ) : (
              <>
                <Befriend person={person} relation={relation} onChange={set} />
                {relation === 'friends' && <GlassButton size="lg" icon={<MessageCircle strokeWidth={2.8} />} iconPosition="start" onClick={() => void api.openChat([person.id]).then((c) => go({ to: '/chats/$id', params: { id: c.id } }), announce.oops)}>Message</GlassButton>}
                <GlassDropdownMenu>
                  <GlassDropdownMenuTrigger className="size-12" aria-label="More"><Ellipsis strokeWidth={3} /></GlassDropdownMenuTrigger>
                  <GlassDropdownMenuContent>
                    <GlassDropdownMenuItem onSelect={() => setReporting(true)}>Report</GlassDropdownMenuItem>
                    {relation !== 'blocked' && <GlassDropdownMenuItem onSelect={() => void api.block(person.id).then((r) => (set(r.relation), announce.done(`${person.name} is blocked`, 'You won’t see each other anywhere.')), announce.oops)}>Block</GlassDropdownMenuItem>}
                  </GlassDropdownMenuContent>
                </GlassDropdownMenu>
              </>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 px-5 pt-14 pb-36 min-[900px]:pt-20 min-[900px]:pr-[5vw] min-[900px]:pl-4">
          {posts && posts.length > 0 && (
            <div className="no-bar -mx-5 flex gap-4 overflow-x-auto px-5 pt-3 pb-9 min-[900px]:mr-[-5vw] min-[900px]:pr-[5vw]">
              {posts.filter((p) => !p.sealed).slice(0, 12).map((p: Post, i) => (
                <motion.div key={p.id} initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: i * 0.05 }} className="shrink-0">
                  <Link to="/p/$id" params={{ id: p.id }} className="block transition-transform duration-300 ease-pop hover:-translate-y-1.5" style={{ height: 236, width: 236 * shapeOf(p) }}>
                    <PostFace post={p}><Stickers post={p} size={58} /></PostFace>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5">
            <h2 className="loud text-[32px]">{count(Object.entries(profile.year).reduce((n, [d, e]) => n + (d.startsWith(`${year}-`) ? e.posts : 0), 0), 'post')} in {year}</h2>
            {years.length > 1 && <GlassTabs options={years.map((y) => ({ value: String(y), label: String(y) }))} value={String(year)} onValueChange={(y) => setYear(+y)} aria-label="Year" />}
          </div>
          <YearField key={year} year={year} entries={profile.year} onPick={pickDay} />
          {profile.friends.length > 0 && (
            <>
              <h2 className="loud pt-10 pb-5 text-[32px]">{count(profile.friendCount, 'friend')}</h2>
              <div className="flex flex-wrap gap-x-3 gap-y-5">
                {profile.friends.map((f) => (
                  <Link key={f.id} to="/u/$username" params={{ username: f.username }} className="group flex w-[86px] flex-col items-center gap-2">
                    <span className="transition-transform duration-300 ease-pop group-hover:-translate-y-2 group-hover:rotate-6"><Face face={f.face} photo={f.photo} size={64} on={Object.is(tone.num, toneByName(f.face.color).bg) ? f.face.color : undefined} /></span>
                    <span className="say w-full truncate text-center text-[14px]">{f.name.split(' ')[0]}</span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <AnimatePresence>{editing && <Edit onDone={() => setEditing(false)} />}</AnimatePresence>
      <ReportDialog open={reporting} onOpenChange={setReporting} about={{ personId: person.id }} />
    </div>
  )
}
