import { Check, Plus } from 'lucide-react'
import type { Person, Relation } from '@shared/types'
import { announce } from '@/app/announce'
import { GlassButton } from '@/components/liquid-glass'
import { api, queries } from '@/lib/api'
import { sound } from '@/lib/sound'

const SAYS: Record<Relation, string> = { self: '', friends: 'Friends', asked: 'Asked', asks: 'Say yes', none: 'Add', blocked: 'Unblock' }

/** The one button for whatever two people are to each other. */
export function Befriend({ person, relation, size = 'lg', onChange, className }: { person: Person; relation: Relation; size?: 'md' | 'lg'; onChange?: (relation: Relation) => void; className?: string }) {
  if (relation === 'self') return null
  const act = async () => {
    try {
      const now = relation === 'blocked' ? await api.unblock(person.id) : relation === 'none' || relation === 'asks' ? await api.befriend(person.id) : await api.unfriend(person.id)
      if (relation === 'asks') sound.seal()
      else sound.pop()
      onChange?.(now.relation)
      for (const key of ['friends', 'asks', 'people', 'profile', 'map', 'calendar', 'day']) void queries.invalidateQueries({ queryKey: [key] })
    } catch (error) {
      announce.oops(error)
    }
  }
  const eager = relation === 'none' || relation === 'asks'
  return (
    <GlassButton size={size} material={eager ? 'tinted' : 'clear'} className={`${eager ? 'bg-[#0c0c0e] text-white' : ''} ${className ?? ''}`} icon={relation === 'none' ? <Plus strokeWidth={3.4} /> : relation === 'friends' || relation === 'asks' ? <Check strokeWidth={3.4} /> : undefined} iconPosition="start" onClick={relation === 'friends' ? () => { if (confirm(`Stop being friends with ${person.name}?`)) return act() } : act} aria-label={`${SAYS[relation]}: ${person.name}`}>
      {SAYS[relation]}
    </GlassButton>
  )
}
