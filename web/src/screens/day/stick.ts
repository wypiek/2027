import { useSyncExternalStore } from 'react'
import type { StickerId } from '@shared/stickers'
import type { Me, Post, Sticker } from '@shared/types'
import { announce } from '@/app/announce'
import { patchPost } from '@/app/live'
import { useApp } from '@/app/store'
import { api, keys, queries } from '@/lib/api'
import { buzz, sound } from '@/lib/sound'

/** Stickers that have only just landed on this screen: they get the smack, the rest lie still. */
const fresh = new Set<string>()
export const isFresh = (id: string) => fresh.has(id)

const within = (n: number) => Math.min(1, Math.max(0, n))
/** Sticks one on at once, and takes it back off if the server says no. */
export async function stick(post: Pick<Post, 'id'>, sticker: StickerId, x: number, y: number, turn = Math.random() * 30 - 15) {
  const me = queries.getQueryData<Me>(keys.me)
  if (!me) return
  const temp: Sticker = { id: `temp-${Math.random()}`, sticker, x: within(x), y: within(y), turn: Math.round(turn), size: 1, by: me }
  fresh.add(temp.id)
  useApp.getState().set({ lastSticker: sticker })
  sound.smack()
  buzz(14)
  patchPost(post.id, (p) => ({ ...p, stickers: [...p.stickers, temp] }))
  try {
    const real = await api.stick(post.id, { sticker, x: temp.x, y: temp.y, turn: temp.turn, size: 1 })
    // Same place on the same post: the swap should not be seen, so it keeps its key.
    alias.set(real.id, temp.id)
    patchPost(post.id, (p) => ({ ...p, stickers: [...p.stickers.filter((s) => s.id !== temp.id && s.id !== real.id), real] }))
  } catch (error) {
    patchPost(post.id, (p) => ({ ...p, stickers: p.stickers.filter((s) => s.id !== temp.id) }))
    announce.oops(error)
  }
}
const alias = new Map<string, string>()
export const stickerKey = (id: string) => alias.get(id) ?? id

export async function peel(post: Pick<Post, 'id'>, id: string) {
  patchPost(post.id, (p) => ({ ...p, stickers: p.stickers.filter((s) => s.id !== id) }))
  sound.pop()
  await api.peel(id).catch((error) => (announce.oops(error), void queries.invalidateQueries({ queryKey: ['day'] })))
}

/** The sticker in the air: lifted off the sheet and following a finger. */
export type Held = { sticker: StickerId; x: number; y: number; over: string | null } | null
let held: Held = null
const tell = new Set<() => void>()
export const hold = (next: Held) => {
  held = next
  tell.forEach((f) => f())
}
export const useHeld = <T,>(pick: (held: Held) => T) => useSyncExternalStore((f) => (tell.add(f), () => void tell.delete(f)), () => pick(held))

/** The post under a point, if a sticker would take to it. */
export function postAt(x: number, y: number) {
  const el = document.elementsFromPoint(x, y).map((e) => e.closest<HTMLElement>('[data-sticks]')).find(Boolean)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { id: el.dataset.sticks!, x: (x - r.left) / r.width, y: (y - r.top) / r.height }
}
