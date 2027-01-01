import { useEffect, useRef, useState } from 'react'

export type Take = { blob: Blob; url: string; duration: number; peaks: number[] }
export const LONGEST = 60

/** Records a voice, and keeps the loudness of it on the way so there is a waveform to show. */
export function useRecorder() {
  const [state, setState] = useState<'idle' | 'asking' | 'on' | 'done'>('idle')
  const [level, setLevel] = useState(0)
  const [time, setTime] = useState(0)
  const [take, setTake] = useState<Take | null>(null)
  const [denied, setDenied] = useState(false)
  const live = useRef<{ recorder: MediaRecorder; stream: MediaStream; ctx: AudioContext; frame: number; keep: boolean } | null>(null)

  const close = () => {
    const l = live.current
    if (!l) return
    cancelAnimationFrame(l.frame)
    l.stream.getTracks().forEach((t) => t.stop())
    void l.ctx.close()
    live.current = null
    setLevel(0)
  }
  useEffect(() => () => {
    if (live.current) live.current.keep = false
    live.current?.recorder.stop()
    close()
  }, [])

  const start = async () => {
    setDenied(false)
    setState('asking')
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      setDenied(true)
      return setState('idle')
    }
    const ctx = new AudioContext()
    const ear = ctx.createAnalyser()
    ear.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(ear)
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t))
    const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48_000 })
    const bits: Blob[] = []
    const loud: number[] = []
    const began = performance.now()
    const wave = new Float32Array(ear.fftSize)
    const session = (live.current = { recorder, stream, ctx, frame: 0, keep: true })
    const listen = () => {
      ear.getFloatTimeDomainData(wave)
      let sum = 0
      for (const v of wave) sum += v * v
      const now = Math.min(1, Math.sqrt(sum / wave.length) * 4.2)
      loud.push(now)
      setLevel(now)
      const t = (performance.now() - began) / 1000
      setTime(t)
      if (t >= LONGEST) return recorder.stop()
      session.frame = requestAnimationFrame(listen)
    }
    recorder.ondataavailable = (e) => e.data.size && bits.push(e.data)
    recorder.onstop = () => {
      const duration = Math.min(LONGEST, (performance.now() - began) / 1000)
      close()
      if (!session.keep || duration < 0.6) return setState('idle')
      const top = Math.max(0.2, ...loud)
      const peaks = Array.from({ length: 48 }, (_, i) => Math.max(0.04, ...loud.slice(Math.floor((i * loud.length) / 48), Math.floor(((i + 1) * loud.length) / 48) + 1)) / top)
      const blob = new Blob(bits, { type: recorder.mimeType.split(';')[0] })
      setTake({ blob, url: URL.createObjectURL(blob), duration, peaks })
      setState('done')
    }
    setTime(0)
    recorder.start(250)
    setState('on')
    listen()
  }
  const stop = () => live.current?.recorder.stop()
  const clear = () => {
    if (take) URL.revokeObjectURL(take.url)
    setTake(null)
    setTime(0)
    setState('idle')
  }
  return { state, level, time, take, denied, start, stop, clear }
}
