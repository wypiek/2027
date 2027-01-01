import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { GlassButton } from '@/components/liquid-glass'

type Photo = { file: string; title: string; author: string; source: string; license: string }

/** The people whose work this stands on. The demo photos are only there when the demo is. */
export function CreditsScreen() {
  const go = useNavigate()
  const { data } = useQuery({ queryKey: ['credits'], queryFn: (): Promise<Photo[]> => import('../../../../server/demo/photos/credits.json').then((m) => m.default), staleTime: Infinity })
  const link = 'underline decoration-2 underline-offset-4 opacity-80 hover:opacity-100'
  return (
    <div className="no-bar absolute inset-0 overflow-y-auto">
      <div aria-hidden className="fixed inset-0 -z-10 bg-paper" />
      <div className="mx-auto flex max-w-[820px] flex-col gap-10 px-6 pt-14 pb-40">
        <header className="flex items-start justify-between"><h1 className="shout text-[clamp(44px,5vw,66px)]">Credits</h1><GlassButton size="lg" className="w-12 !px-0" aria-label="Back" icon={<ArrowLeft strokeWidth={3.2} />} onClick={() => go({ to: '/settings' })} /></header>
        <ul className="flex flex-col gap-3 text-[19px]">
          <li>The glass is <a className={link} href="https://github.com/bilalgursen/liquid-glass">Liquid Glass</a> by Bilal Gursen. MIT.</li>
          <li>The dials and switches are <a className={link} href="https://github.com/TechSquidTV/Analog-UI">Analog UI</a> by TechSquidTV. MIT.</li>
          <li>The type is <a className={link} href="https://fonts.google.com/specimen/Google+Sans+Flex">Google Sans Flex</a>, set fully round. SIL Open Font License.</li>
          <li>The map is <a className={link} href="https://openfreemap.org">OpenFreeMap</a>, from the work of <a className={link} href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors.</li>
          <li>The small icons are <a className={link} href="https://lucide.dev">Lucide</a>. ISC.</li>
        </ul>
        {data && data.length > 0 && (
          <section>
            <h2 className="loud pb-4 text-[28px]">Demo photos</h2>
            <ul className="flex flex-col gap-2 text-[16px] text-quiet">
              {data.map((p) => <li key={p.file}><a className={link} href={p.source}>{p.title || p.file}</a> by {p.author}, CC BY 2.0</li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
