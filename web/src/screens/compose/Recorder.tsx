import { Pause, Play, RotateCcw } from 'lucide-react'
import { Indicator } from '@/components/analog-ui/registry/components/analog/Indicator'
import { LCDDisplay } from '@/components/analog-ui/registry/components/analog/LCDDisplay'
import { Meter } from '@/components/analog-ui/registry/components/analog/Meter'
import { PushButton } from '@/components/analog-ui/registry/components/analog/PushButton'
import { AnalogLightingProvider } from '@/components/analog-ui/registry/hooks/use-analog-lighting'
import { GlassButton } from '@/components/liquid-glass'
import { LONGEST, type Take, type useRecorder } from '@/lib/recorder'
import { seconds } from '@/lib/time'
import { Bars, useVoice } from '@/ui/Wave'

function Playback({ take, onRedo }: { take: Take; onRedo: () => void }) {
  const voice = useVoice({ url: take.url, duration: take.duration })
  return (
    <div className="flex w-full max-w-[720px] flex-col items-center gap-8">
      <div className="h-[min(26vh,220px)] w-full"><Bars peaks={take.peaks} at={voice.at} playing={voice.playing} onSeek={voice.seek} label="Your recording" /></div>
      <div className="flex items-center gap-2.5">
        <GlassButton size="lg" onClick={voice.toggle} icon={voice.playing ? <Pause fill="currentColor" strokeWidth={0} /> : <Play fill="currentColor" strokeWidth={0} />} iconPosition="start">{voice.playing ? 'Pause' : 'Play it back'}</GlassButton>
        <GlassButton size="lg" onClick={onRedo} icon={<RotateCcw strokeWidth={3} />} iconPosition="start">Again</GlassButton>
      </div>
    </div>
  )
}

/** A real machine for a real voice: red button, needle, and a clock that means it. */
export function Recorder({ recorder }: { recorder: ReturnType<typeof useRecorder> }) {
  const { state, level, time, take, denied } = recorder
  if (take) return <Playback take={take} onRedo={recorder.clear} />
  const on = state === 'on'
  return (
    <AnalogLightingProvider interactiveLighting>
      <div className="analog flex w-[min(92vw,440px)] flex-col gap-6 rounded-[2.5rem] p-6" style={{ background: 'linear-gradient(180deg,#f4f5f8,#cfd2da)', boxShadow: 'inset 0 2px 1px #fff, inset 0 -3px 4px rgb(0 0 0 / .18), 0 30px 60px -20px rgb(0 0 0 / .45)', color: '#17181c' }}>
        <div className="flex items-center gap-5">
          <LCDDisplay value={`${seconds(time).padStart(5, '0')}`} label={on ? 'Recording' : 'Ready'} units={`/ ${seconds(LONGEST)}`} size="md" className="min-w-0 flex-1" />
          <Indicator isOn={on} tone="destructive" size="sm" aria-label={on ? 'Recording' : 'Not recording'} />
        </div>
        <Meter value={Math.round(level * 100)} min={0} max={100} ballistics="vu" orientation="horizontal" variant="display" tone="success" segments={26} aria-label="Level" className="w-full" />
        <div className="flex justify-center pt-1 pb-2">
          <PushButton variant="black" width={200} height={74} aria-pressed={on} disabled={state === 'asking'} onClick={() => (on ? recorder.stop() : void recorder.start())}>
            <span className="flex items-center gap-2.5" style={{ fontFamily: 'var(--font-sans)', letterSpacing: 0, fontSize: 19, textTransform: 'none' }}>
              <span className="size-4 bg-[#ff3b30] transition-[border-radius] duration-200" style={{ borderRadius: on ? 3 : 99 }} />
              {on ? 'Stop' : state === 'asking' ? 'One sec' : 'Record'}
            </span>
          </PushButton>
        </div>
        <p className="say text-center text-[14px] opacity-70" role="status">{denied ? 'The microphone is off for 2027. Allow it in your browser, then try again.' : on ? 'Go on, we’re listening' : `Up to ${LONGEST} seconds`}</p>
      </div>
    </AnalogLightingProvider>
  )
}
