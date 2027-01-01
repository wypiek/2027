import { useQuery } from '@tanstack/react-query'
import type { Me } from '@shared/types'
import { api, keys, queries, Refused } from '@/lib/api'

const load = () => api.me().catch((error) => {
  if (error instanceof Refused && error.status === 401) return null
  throw error
})
export const meQuery = { queryKey: keys.me, queryFn: load, staleTime: 60_000 }
/** You, or null while nobody is signed in, or undefined until we know. */
export const useMaybeMe = () => useQuery(meQuery).data
export const useMe = () => useQuery(meQuery).data as Me
export const setMe = (change: Partial<Me> | ((me: Me) => Me)) => queries.setQueryData<Me | null>(keys.me, (me) => me && (typeof change === 'function' ? change(me) : { ...me, ...change }))
