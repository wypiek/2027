/** The sticker sheet. Ids are stored, so add to the list but never rename one. */
export const STICKERS = [
  'heart', 'lol', 'fire', 'nope', 'star', 'eyes', 'wow', 'melt', 'yes', 'cry',
  'bolt', 'cherry', 'real', 'daisy', 'missu', 'ghost', 'mwah', 'dizzy', 'cool', 'party',
] as const
export type StickerId = (typeof STICKERS)[number]
