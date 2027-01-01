import { useNavigate } from '@tanstack/react-router'
import type { Note } from '@/app/announce'
import { GlassToast, GlassToastDescription, GlassToaster, GlassToastTitle } from '@/components/liquid-glass/glass-toast'
import { useWide } from '@/lib/hooks'
import { Face } from './Face'

/** News comes with the face of whoever it is from. */
export function Toasts() {
  const go = useNavigate()
  const wide = useWide()
  return (
    <GlassToaster gather={false} side="top" align={wide ? 'end' : 'center'} title="News">
      {(t) => {
        const note = (t.data ?? {}) as Note
        return (
          <GlassToast icon={note.face ? <Face face={note.face.face} photo={note.face.photo} size={40} mood="glee" /> : undefined}>
            <button type="button" className="block w-full text-left" onClick={() => note.to && go({ to: note.to })}>
              <GlassToastTitle>{t.title}</GlassToastTitle>
              {t.description && <GlassToastDescription className="line-clamp-2">{t.description}</GlassToastDescription>}
            </button>
          </GlassToast>
        )
      }}
    </GlassToaster>
  )
}
