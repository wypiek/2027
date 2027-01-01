import { useState } from 'react'
import { announce } from '@/app/announce'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'

const REASONS = [
  ['mean', 'It’s mean to someone'],
  ['unsafe', 'Someone could get hurt'],
  ['spam', 'It’s spam, or a scam'],
  ['other', 'Something else'],
] as const

export function ReportDialog({ open, onOpenChange, about }: { open: boolean; onOpenChange: (open: boolean) => void; about: { postId?: string; personId?: string } }) {
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>('mean')
  const [note, setNote] = useState('')
  const send = () =>
    api.report({ ...about, reason, note }).then(() => announce.done('Thanks for telling us', 'Somebody will look at it.'), announce.oops)
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="w-[min(92vw,420px)]">
        <GlassDialogTitle>What’s wrong with it?</GlassDialogTitle>
        <GlassDialogDescription>They won’t know it was you.</GlassDialogDescription>
        <div role="radiogroup" aria-label="Reason" className="flex flex-col gap-1.5 py-3">
          {REASONS.map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={reason === value} onClick={() => setReason(value)} className={cn('say rounded-2xl px-4 py-3 text-left text-[16px] transition-colors', reason === value ? 'bg-ink text-paper' : 'bg-ink/8')}>{label}</button>
          ))}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Anything we should know?" aria-label="Note" className="mt-1.5 resize-none rounded-2xl bg-ink/8 px-4 py-3 text-[16px] outline-none" />
        </div>
        <GlassDialogFooter>
          <GlassDialogClose variant="quiet">Never mind</GlassDialogClose>
          <GlassDialogClose variant="destructive" onClick={() => void send()}>Report</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
