import { create } from 'zustand'
import type { Post } from '@shared/types'

type Opened = { id: string | null; rect: DOMRect | null }
const store = create<Opened>()(() => ({ id: null, rect: null }))
/** Which card is open, and where on the screen it was lifted from, so that it can fly out and back. */
export const opened = {
  use: store,
  now: store.getState,
  from: (_: Post, el: HTMLElement | null) => store.setState({ id: null, rect: el?.getBoundingClientRect() ?? null }),
  show: (id: string) => store.setState({ id }),
  done: () => store.setState({ id: null, rect: null }),
  /** Where the card is now: it may have moved since. */
  home: (id: string) => document.querySelector(`[data-card="${id}"]`)?.getBoundingClientRect() ?? null,
}
