import type { Settings } from '@shared/types'
import { useMedia } from './hooks'

export const useDark = (theme: Settings['theme'] = 'auto') => {
  const night = useMedia('(prefers-color-scheme: dark)')
  return theme === 'dark' || (theme === 'auto' && night)
}
