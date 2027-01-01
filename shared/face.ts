export const SHAPES = ['circle', 'squircle', 'flower', 'pebble', 'clover', 'egg', 'cookie', 'cloud', 'gem', 'bread'] as const
export const EYES = ['dots', 'tall', 'wide', 'sleepy', 'happy', 'wink', 'side', 'shades', 'specs', 'lashes', 'cyclops', 'sparkle'] as const
export const MOUTHS = ['smile', 'grin', 'flat', 'oh', 'tongue', 'smirk', 'cat', 'teeth', 'wobble', 'none'] as const
export const HATS = ['none', 'sprout', 'beanie', 'bow', 'cap', 'antenna', 'party', 'headphones', 'halo', 'horns'] as const

export type Face = {
  /** A tone name from `TONES`. */
  color: string
  shape: (typeof SHAPES)[number]
  eyes: (typeof EYES)[number]
  mouth: (typeof MOUTHS)[number]
  hat: (typeof HATS)[number]
}
