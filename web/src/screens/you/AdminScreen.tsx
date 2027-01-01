import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { announce } from '@/app/announce'
import { GlassButton } from '@/components/liquid-glass'
import { api, queries, Refused } from '@/lib/api'
import { ago } from '@/lib/time'
import { Face } from '@/ui/Face'
import { PostFace, shapeOf } from '../day/PostCard'

const WHY: Record<string, string> = { mean: 'It’s mean to someone', unsafe: 'Someone could get hurt', spam: 'Spam or a scam', other: 'Something else' }

export function AdminScreen() {
  const { data, error } = useQuery({ queryKey: ['reports'], queryFn: api.reports })
  const close = (id: string, action: 'remove' | 'keep') => void api.closeReport(id, action).then(() => queries.invalidateQueries({ queryKey: ['reports'] }), announce.oops)
  return (
    <div className="no-bar absolute inset-0 overflow-y-auto">
      <div aria-hidden className="fixed inset-0 -z-10 bg-paper" />
      <div className="mx-auto max-w-[900px] px-6 pt-14 pb-40">
        <h1 className="shout pb-10 text-[clamp(44px,5vw,66px)]">Reports</h1>
        {error && <p className="loud max-w-[16ch] text-[30px] text-quiet">{error instanceof Refused && error.status === 404 ? 'Only the people who run this place can look in here' : 'That didn’t load'}</p>}
        {data?.length === 0 && <p className="loud text-[30px] text-quiet">Nothing to look at. Lovely</p>}
        <ul className="flex flex-col gap-10">
          {data?.map((r) => (
            <li key={r.id} className="flex flex-wrap gap-6">
              {r.post && <Link to="/p/$id" params={{ id: r.post.id }} style={{ height: 200, width: 200 * shapeOf(r.post) }}><PostFace post={r.post} /></Link>}
              <div className="flex min-w-[260px] flex-1 flex-col gap-3">
                <p className="loud text-[24px]">{WHY[r.reason] ?? r.reason}</p>
                {r.note && <p className="text-[17px]">“{r.note}”</p>}
                <p className="flex items-center gap-2 text-[15px] text-quiet"><Face face={r.by.face} photo={r.by.photo} size={26} still />{r.by.name} about {r.about ? <Link to="/u/$username" params={{ username: r.about.username }} className="underline">{r.about.name}</Link> : 'someone who left'}, {ago(r.createdAt)}</p>
                <div className="flex gap-2.5 pt-1">
                  {r.post && <GlassButton size="lg" material="tinted" className="bg-[#dd3020] text-white" onClick={() => close(r.id, 'remove')}>Take it down</GlassButton>}
                  <GlassButton size="lg" onClick={() => close(r.id, 'keep')}>{r.post ? 'Leave it up' : 'Done'}</GlassButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
