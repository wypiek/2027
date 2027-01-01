import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'
import { toneByName } from '@shared/days'
import type { Me } from '@shared/types'
import { announce } from '@/app/announce'
import { useToday } from '@/app/store'
import { useDayInk } from '@/app/Shell'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { api, keys, queries, Refused } from '@/lib/api'
import { useWide } from '@/lib/hooks'
import { sound } from '@/lib/sound'
import { Face } from '@/ui/Face'
import { FaceMaker, randomFace } from '@/ui/FaceMaker'
import { Wordmark } from '@/ui/Wordmark'

const enter = (me: Me) => {
  sound.seal()
  queries.clear()
  queries.setQueryData(keys.me, me)
}
const field = { size: 'lg' as const, clearable: false, className: 'w-full', inputClassName: 'text-[#0c0c0e] placeholder:text-[#0c0c0e] placeholder:opacity-50 text-[18px]' }

function Room({ bg, ink, onBack, children }: { bg: string; ink: string; onBack: () => void; children: ReactNode }) {
  return (
    <main className="no-bar fixed inset-0 flex flex-col overflow-y-auto transition-colors duration-500" style={{ color: ink, '--word-eye': bg } as React.CSSProperties}>
      {/* Beside the glass, not around it: glass takes the colour of what it stands in. */}
      <div aria-hidden className="fixed inset-0 -z-10 transition-colors duration-500" style={{ backgroundColor: bg }} />
      <header className="flex shrink-0 items-center justify-between px-5 pt-5 min-[900px]:px-10 min-[900px]:pt-8">
        <Wordmark size={38} />
        <GlassButton size="lg" className="w-12 !px-0" aria-label="Back" icon={<ArrowLeft strokeWidth={3.2} />} onClick={onBack} />
      </header>
      {children}
    </main>
  )
}

const slide = { initial: { x: 90, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: { x: -90, opacity: 0, transition: { duration: 0.14 } }, transition: { type: 'spring', stiffness: 320, damping: 28 } } as const

/** Three questions, in the order a person would ask them: what are you like, who are you, how do we know it’s you. */
export function Join() {
  const go = useNavigate()
  const wide = useWide()
  const [step, setStep] = useState(0)
  const [face, setFace] = useState(randomFace)
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [edited, setEdited] = useState(false)
  const [password, setPassword] = useState('')
  const [invite, setInvite] = useState('')
  const { data: options } = useQuery({ queryKey: ['options'], queryFn: api.options })
  const tone = toneByName(face.color)
  const handle = edited ? username : name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 20)
  const shaped = /^[a-z0-9_]{2,20}$/.test(handle)
  const { data: taken } = useQuery({ queryKey: ['taken', handle], queryFn: ({ signal }) => api.taken(handle, signal), enabled: shaped && step === 1 })
  const named = Boolean(name.trim()) && shaped && taken?.taken === false
  const join = async () => {
    const me = await api.join({ name: name.trim(), username: handle, password, face, invite: invite.trim() || undefined })
    setTimeout(() => (enter(me), void go({ to: '/' })), 650)
  }
  // The room is the other way round from your colour, so that you stand out in it.
  return (
    <Room bg={tone.num} ink="#0c0c0e" onBack={() => (step ? setStep(step - 1) : void go({ to: '/' }))}>
      <div className="grid flex-1 place-items-center px-5 py-8">
        <AnimatePresence mode="popLayout" initial={false}>
          {step === 0 && (
            <motion.div key="face" {...slide} className="flex w-full max-w-[680px] flex-col items-center gap-8">
              <h1 className="shout text-center text-[clamp(44px,6vw,88px)]">This is you</h1>
              <FaceMaker face={face} onChange={setFace} size={wide ? 230 : 180} />
              <GlassButton size="xl" material="tinted" className="bg-[#0c0c0e] text-white" icon={<ArrowRight strokeWidth={3.2} />} iconPosition="end" onClick={() => setStep(1)}>That’s me</GlassButton>
            </motion.div>
          )}
          {step === 1 && (
            <motion.form key="name" {...slide} onSubmit={(e) => (e.preventDefault(), named && setStep(2))} className="flex w-full max-w-[440px] flex-col items-center gap-8">
              <Face face={face} size={150} looks />
              <h1 className="shout text-center text-[clamp(40px,5vw,72px)]">And you’re called?</h1>
              <div className="flex w-full flex-col gap-3">
                <GlassInput {...field} autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Your name" aria-label="Your name" autoComplete="name" />
                <GlassInput {...field} value={handle} onChange={(e) => (setEdited(true), setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')))} maxLength={20} start="@" placeholder="username" aria-label="Username" autoCapitalize="none" autoComplete="username" />
                <p className="say h-6 text-center text-[15px]" role="status">{handle && !shaped ? 'Two letters or more' : taken?.taken ? `@${handle} is somebody else` : named ? `@${handle} is yours` : ''}</p>
              </div>
              <GlassButton type="submit" size="xl" material="tinted" className="bg-[#0c0c0e] text-white" disabled={!named} icon={<ArrowRight strokeWidth={3.2} />} iconPosition="end">Next</GlassButton>
            </motion.form>
          )}
          {step === 2 && (
            <motion.form key="key" {...slide} onSubmit={(e) => e.preventDefault()} className="flex w-full max-w-[440px] flex-col items-center gap-8">
              <Face face={face} size={150} mood={password ? 'sleep' : undefined} />
              <h1 className="shout text-center text-[clamp(40px,5vw,72px)]">{password ? 'Not looking' : 'Pick a password'}</h1>
              <div className="flex w-full flex-col gap-3">
                <input type="text" name="username" autoComplete="username" value={handle} readOnly hidden />
                <GlassInput {...field} autoFocus type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="8 characters or more" aria-label="Password" autoComplete="new-password" />
                {options?.invite && <GlassInput {...field} value={invite} onChange={(e) => setInvite(e.target.value)} placeholder="Invite code" aria-label="Invite code" />}
              </div>
              <GlassActionButton type="submit" size="lg" material="tinted" className="bg-[#0c0c0e] text-white" disabled={password.length < 8 || (options?.invite && !invite.trim())} pendingLabel="Setting up your year" successLabel="You’re in" onAction={join} onActionError={announce.oops}>Start 2027</GlassActionButton>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </Room>
  )
}

export function Login() {
  const go = useNavigate()
  const today = useToday((t) => t.today)
  useDayInk(today)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState('')
  const [face] = useState(randomFace)
  useEffect(() => setWrong(''), [username, password])
  const login = async () => {
    const me = await api.login(username.trim().replace(/^@/, ''), password)
    setTimeout(() => (enter(me), void go({ to: '/' })), 500)
  }
  return (
    <Room bg="var(--day-bg)" ink="var(--day-ink)" onBack={() => go({ to: '/' })}>
      <div className="grid flex-1 place-items-center px-5 pb-16">
        <form onSubmit={(e) => e.preventDefault()} className="flex w-full max-w-[420px] flex-col items-center gap-8">
          <motion.div key={wrong} animate={wrong ? { x: [0, -16, 14, -9, 5, 0] } : {}} transition={{ duration: 0.45 }}><Face face={face} size={150} looks={!password} mood={wrong ? 'sad' : password ? 'sleep' : undefined} /></motion.div>
          <h1 className="shout text-center text-[clamp(44px,5.4vw,80px)]">{wrong ? 'Hm, no' : 'Oh, hi again'}</h1>
          <div className="flex w-full flex-col gap-3">
            <GlassInput {...field} autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" aria-label="Username" autoCapitalize="none" autoComplete="username" />
            <GlassInput {...field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" aria-label="Password" autoComplete="current-password" />
            <p role="alert" className="say min-h-6 text-center text-[15px]">{wrong}</p>
          </div>
          <GlassActionButton type="submit" size="lg" material="tinted" className="bg-day-ink text-day" disabled={!username || !password} successLabel="Come in" onAction={login} onActionError={(e) => setWrong(e instanceof Refused ? e.message : 'Something broke. Try again.')}>Log in</GlassActionButton>
        </form>
      </div>
    </Room>
  )
}
