import { motion } from 'motion/react'
import { toneByName } from '@shared/days'
import type { Post } from '@shared/types'
import { LCDDisplay } from '@/components/analog-ui/registry/components/analog/LCDDisplay'
import { useTicker } from '@/lib/hooks'
import { countdown } from '@/lib/time'
import { Face } from '@/ui/Face'
import { standOut } from './PostCard'

/** Something sealed until later. Nobody but the calendar can open it. */
export function Capsule({ post, height }: { post: Post; height: number }) {
  useTicker(1000)
  const tone = standOut(toneByName(post.author.face.color), post.day)
  const width = height * 0.46
  return (
    <motion.div className="relative shrink-0" style={{ width, height }} whileHover={{ rotate: [0, -3, 3, -2, 2, 0], transition: { duration: 0.5 } }} whileTap={{ scale: 0.96 }}>
      <div className="absolute inset-0 overflow-hidden rounded-full" style={{ background: '#fff' }}>
        <div className="absolute inset-x-0 top-0 h-1/2" style={{ background: tone.bg }} />
        <div className="absolute inset-x-0 top-1/2 h-[3px] bg-black/15" />
        <div className="absolute top-[9%] left-[13%] h-[30%] w-[9%] rounded-full bg-white/45" />
        <div className="absolute top-[56%] left-[13%] h-[22%] w-[9%] rounded-full bg-black/5" />
      </div>
      <div className="absolute inset-x-0 top-[11%] flex justify-center">
        <Face face={post.author.face} photo={post.author.photo} size={width * 0.8} mood="sleep" />
      </div>
      <div className="analog absolute inset-x-0 top-[59%] flex justify-center">
        <LCDDisplay value={countdown(post.opensAt!)} label="Opens in" size="sm" />
      </div>
    </motion.div>
  )
}
