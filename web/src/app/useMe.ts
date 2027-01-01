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
/** You, for anything only shown to somebody signed in. On the way out it is still who it was: a screen may draw once more before it goes. */
let seen: Me
export const useMe = () => {
  const { data } = useQuery(meQuery)
  if (data) seen = data
  return seen
}
export const setMe = (change: Partial<Me> | ((me: Me) => Me)) => queries.setQueryData<Me | null>(keys.me, (me) => me && (typeof change === 'function' ? change(me) : { ...me, ...change }))

/** Somebody else is at the screen now (or nobody): nothing of whoever was here before stays. */
export const switchTo = (me: Me | null) => {
  queries.removeQueries({ predicate: (q) => q.queryKey[0] !== keys.me[0] })
  queries.setQueryData(keys.me, me)
}
