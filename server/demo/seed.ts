import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { addDays, type Day, localDay } from '../../shared/days'
import type { Face } from '../../shared/face'
import type { StickerId } from '../../shared/stickers'
import { hashPassword } from '../auth'
import { newId, sql } from '../db'
import { saveAudio, saveImage } from '../media'

const PHOTOS = path.resolve(process.env.DEMO_DIR ?? './server/demo/photos')
export const DEMO = { username: 'demo', password: 'demo2027' }

const face = (color: string, shape: Face['shape'], eyes: Face['eyes'], mouth: Face['mouth'], hat: Face['hat'] = 'none'): Face => ({ color, shape, eyes, mouth, hat })
const CAST = {
  demo: { name: 'Robin', face: face('lemon', 'circle', 'wide', 'smile', 'sprout'), bio: 'this is the demo account. poke around, nothing here is precious', status: 'just looking', at: [40.7209, -73.9962] },
  dani: { name: 'Dani Okafor', face: face('tomato', 'squircle', 'shades', 'grin'), bio: 'bikes, bass, bad puns', status: 'on the bike', at: [40.7033, -73.9881] },
  tomasz: { name: 'Tomasz', face: face('pitch', 'egg', 'specs', 'flat', 'beanie'), bio: 'i photograph lunch so you don’t have to', status: 'hungry', at: [40.7265, -73.9815] },
  ines: { name: 'Inês', face: face('bubblegum', 'flower', 'happy', 'cat'), bio: 'lisbon → new york → nap', status: 'asleep probably', at: [40.7128, -73.9573] },
  jules: { name: 'Jules', face: face('sky', 'cloud', 'sleepy', 'smirk', 'headphones'), bio: 'night shift at the record shop', status: 'side B', at: [40.7081, -73.9571] },
  bea: { name: 'Bea Lindqvist', face: face('tangerine', 'cookie', 'sparkle', 'tongue'), bio: 'dog first, person second', status: 'at the park (again)', at: [40.6712, -73.9636] },
  marcus: { name: 'Marcus', face: face('teal', 'bread', 'dots', 'teeth', 'cap'), bio: 'tennis on tuesdays. ask me about my serve', status: '40–love', at: [40.7359, -74.0003] },
  yuki: { name: 'Yuki', face: face('lilac', 'pebble', 'lashes', 'oh', 'bow'), bio: 'aquarium member since 2019', status: '', at: [40.5744, -73.9749] },
  hank: { name: 'Hank', face: face('cocoa', 'clover', 'side', 'wobble'), bio: 'mostly here for the cats', status: 'do not disturb (cat on lap)', at: [40.7484, -73.9857] },
  lola: { name: 'Lola', face: face('raspberry', 'gem', 'wink', 'smile', 'party'), bio: 'it’s always somebody’s birthday', status: 'bringing balloons', at: [40.6892, -73.9442] },
  sten: { name: 'Sten', face: face('mint', 'flower', 'cyclops', 'smirk', 'antenna'), bio: 'new here. i like boats', status: '', at: [40.6743, -74.0182] },
} satisfies Record<string, { name: string; face: Face; bio: string; status: string; at: [number, number] }>
type Who = keyof typeof CAST

type Draft = {
  by: Who; ago: number; hour: number; photo?: string; body?: string; tone?: string; poll?: [string, number][]; hum?: number
  place?: string; at?: [number, number]; open?: boolean; stuck?: [Who, StickerId, number, number, number?][]; says?: [Who, string][]; sealedOn?: number
}
// `ago` counts back from today; below zero is a capsule still on its way.
const DRAFTS: Draft[] = [
  { by: 'hank', ago: 0, hour: 8.4, photo: 'sofa-cat', body: 'he lives here now. i live on the floor', stuck: [['dani', 'lol', 0.16, 0.2, -12], ['bea', 'heart', 0.84, 0.78, 10], ['yuki', 'melt', 0.72, 0.16, 8]], says: [['bea', 'the paws. THE PAWS'], ['dani', 'rent’s due buddy'], ['hank', 'he pays in hair']] },
  { by: 'dani', ago: 0, hour: 9.1, photo: 'bridge', body: 'beat the train by four minutes', place: 'Manhattan Bridge', at: [40.7074, -73.9908], open: true, stuck: [['marcus', 'bolt', 0.87, 0.22, 14], ['jules', 'nope', 0.2, 0.8, -6]], says: [['marcus', 'the train wins on vibes'], ['dani', 'the train has never felt wind']] },
  { by: 'ines', ago: 0, hour: 9.6, body: 'dreamt i was late for a dream. woke up tired twice', tone: 'bubblegum', stuck: [['jules', 'real', 0.84, 0.16, 8]] },
  { by: 'tomasz', ago: 0, hour: 12.3, photo: 'sliders', body: 'these are “for sharing”. we’ll see', place: 'East 9th', at: [40.7292, -73.9877], stuck: [['lola', 'eyes', 0.5, 0.14, -4], ['hank', 'yes', 0.87, 0.75, 12]], says: [['lola', 'i’m two blocks away and very fast'], ['tomasz', 'there are none left'], ['lola', 'i can SEE you']] },
  { by: 'marcus', ago: 0, hour: 13.2, body: 'sunday’s court is booked. who’s losing to me', tone: 'teal', poll: [['me, happily', 3], ['me, under protest', 4], ['i’ll bring snacks', 6]] },
  { by: 'jules', ago: 0, hour: 15.5, body: 'hummed the thing stuck in my head. name it', hum: 0, tone: 'sky', stuck: [['ines', 'dizzy', 0.86, 0.2, 10]], says: [['yuki', 'is this the fridge'], ['jules', 'it’s a CLASSIC'], ['dani', 'it’s the fridge']] },
  { by: 'bea', ago: 0, hour: 16.2, photo: 'coffee-dog', body: 'he ordered. i paid. standard', open: true, stuck: [['demo', 'heart', 0.78, 0.24, 12], ['hank', 'star', 0.14, 0.76, -14]] },

  { by: 'yuki', ago: 1, hour: 11, photo: 'jellyfish', body: 'no brain, no bones, great posture', place: 'Coney Island', at: [40.5744, -73.9749], open: true, stuck: [['ines', 'wow', 0.84, 0.2, 9], ['tomasz', 'ghost', 0.15, 0.7, -8]] },
  { by: 'lola', ago: 1, hour: 14, photo: 'balloons', body: 'i bought all of them. i have a small car', stuck: [['demo', 'party', 0.5, 0.84, -5], ['dani', 'lol', 0.88, 0.16, 11]] },
  { by: 'dani', ago: 1, hour: 18, body: 'new rule: if the plan has more than four messages it’s not a plan it’s a podcast', tone: 'tomato', open: true, stuck: [['marcus', 'real', 0.86, 0.86, 7]] },
  { by: 'hank', ago: 1, hour: 20, photo: 'grump', body: 'asked her to move over', stuck: [['bea', 'nope', 0.25, 0.86, -8]] },
  { by: 'demo', ago: 1, hour: 21, photo: 'latte', body: 'one (1) good coffee', stuck: [['ines', 'yes', 0.82, 0.14, 12], ['jules', 'cool', 0.2, 0.84, -10]], says: [['ines', 'where!!'], ['demo', 'telling you tomorrow so you have to come']] },

  { by: 'bea', ago: 2, hour: 10, photo: 'dog-ball', body: 'forty minutes. same ball.', place: 'Prospect Park', at: [40.6602, -73.969], open: true, stuck: [['marcus', 'fire', 0.13, 0.25, -9]] },
  { by: 'marcus', ago: 2, hour: 12, photo: 'tennis', body: 'net: 1, me: 0', stuck: [['dani', 'cry', 0.78, 0.15, 8]] },
  { by: 'tomasz', ago: 2, hour: 19, photo: 'sushi', body: 'came for one. left after nineteen', stuck: [['yuki', 'eyes', 0.5, 0.86, 0]] },
  { by: 'jules', ago: 2, hour: 23, body: 'the shop is empty and i’m playing the sad one very loud', tone: 'cocoa' },

  { by: 'ines', ago: 3, hour: 9, photo: 'paddling-pool', body: 'rooftop pool (roof of a garage) (pool from a box)', stuck: [['lola', 'cool', 0.83, 0.2, 10]] },
  { by: 'demo', ago: 3, hour: 17, body: 'what do we call the hour between “five minutes away” and arriving', tone: 'lemon', stuck: [['dani', 'lol', 0.84, 0.84, 8], ['hank', 'real', 0.16, 0.14, -8]], says: [['dani', 'dani o’clock'], ['marcus', 'it’s true he does this']] },
  { by: 'yuki', ago: 4, hour: 13, photo: 'bath-duck', body: 'my office today', stuck: [['bea', 'heart', 0.8, 0.8, 9]] },
  { by: 'dani', ago: 4, hour: 16, photo: 'scooter', body: 'not mine. thinking about it a lot', open: true, stuck: [['demo', 'fire', 0.86, 0.17, 10]] },
  { by: 'lola', ago: 4, hour: 20, body: 'cake tonight?', tone: 'raspberry', poll: [['yes', 8], ['yes but i’ll say no first', 2]] },
  { by: 'hank', ago: 5, hour: 9, photo: 'kitten', body: 'the new guy', stuck: [['bea', 'mwah', 0.17, 0.2, -10], ['yuki', 'melt', 0.84, 0.72, 8], ['demo', 'heart', 0.8, 0.2, 12]] },
  { by: 'tomasz', ago: 5, hour: 13, photo: 'pizza', body: 'load-bearing pepperoni' },
  { by: 'marcus', ago: 6, hour: 18, photo: 'taxi', body: 'missed it by this much', place: 'Midtown', at: [40.7549, -73.984], open: true, stuck: [['jules', 'bolt', 0.14, 0.24, -12]] },
  { by: 'demo', ago: 6, hour: 11, photo: 'milkweed', body: 'walked the long way', stuck: [['ines', 'daisy', 0.82, 0.18, 8]] },
  { by: 'ines', ago: 7, hour: 15, photo: 'kite', body: 'it stayed up for nine seconds and i felt everything', place: 'Governors Island', at: [40.6895, -74.0168], stuck: [['lola', 'wow', 0.15, 0.76, -6]] },
  { by: 'jules', ago: 8, hour: 21, photo: 'guitar', body: 'learned one chord. starting a band', stuck: [['dani', 'yes', 0.82, 0.8, 9]] },
  { by: 'bea', ago: 8, hour: 10, photo: 'two-dogs', body: 'big one is scared of small one', open: true },
  { by: 'dani', ago: 9, hour: 12, photo: 'shinkansen', body: 'okay THIS one i can’t beat', open: true, stuck: [['marcus', 'lol', 0.15, 0.2, -9]] },
  { by: 'lola', ago: 10, hour: 16, photo: 'gelato', body: 'four scoops is one each if you have four moods', stuck: [['tomasz', 'heart', 0.85, 0.2, 9]] },
  { by: 'demo', ago: 11, hour: 19, photo: 'lost-balloon', body: 'godspeed', stuck: [['lola', 'cry', 0.3, 0.3, -8], ['hank', 'missu', 0.72, 0.68, 7]], says: [['lola', 'that was the good one'], ['demo', 'he’s free now']] },
  { by: 'yuki', ago: 12, hour: 14, photo: 'ladybug', body: 'she picked me', stuck: [['bea', 'daisy', 0.84, 0.18, 10]] },
  { by: 'hank', ago: 13, hour: 17, photo: 'wagon', body: 'it fits eleven cats. i’m told', open: true },
  { by: 'marcus', ago: 14, hour: 9, photo: 'tent', body: 'set up in the garden. moved back in at 11pm', stuck: [['dani', 'nope', 0.2, 0.2, -7]] },
  { by: 'demo', ago: 15, hour: 13, photo: 'watermelon', body: 'dinner, lunch, and a bit of breakfast' },
  { by: 'tomasz', ago: 16, hour: 20, photo: 'brownies', body: 'the corners are spoken for' },
  { by: 'dani', ago: 17, hour: 18, photo: 'ship', body: 'someone’s commute', place: 'The Battery', at: [40.7033, -74.017], open: true },
  { by: 'ines', ago: 18, hour: 12, photo: 'rapeseed', body: 'sneezed eleven times for this' },
  { by: 'demo', ago: 19, hour: 10, photo: 'lighthouse', body: 'went to see who was on' },
  { by: 'bea', ago: 20, hour: 11, photo: 'frenchie', body: 'eye contact champion', stuck: [['hank', 'eyes', 0.5, 0.15, 0]] },
  { by: 'demo', ago: 22, hour: 16, photo: 'the-l', body: 'loud, late, love it' },
  { by: 'yuki', ago: 23, hour: 15, photo: 'knit-flamingo', body: 'made a friend for my friend', open: true },
  { by: 'lola', ago: 25, hour: 18, photo: 'cocktail', body: 'salad' },
  { by: 'dani', ago: 26, hour: 14, photo: 'windsock', body: 'wind: yes', open: true },
  { by: 'demo', ago: 27, hour: 19, photo: 'bike', body: 'hi old friend' },

  { by: 'lola', ago: -1, hour: 10, body: 'surprise', tone: 'raspberry', sealedOn: 6 },
  { by: 'dani', ago: -3, hour: 18, body: 'the route for saturday', tone: 'tomato', sealedOn: 2 },
  { by: 'bea', ago: -3, hour: 9, photo: 'coffee-dog', body: 'for when you need it', sealedOn: 4 },
  { by: 'demo', ago: -12, hour: 9, body: 'did you call your mum', tone: 'lemon', sealedOn: 8 },
  { by: 'ines', ago: -44, hour: 9, body: 'happy valentine’s to me', tone: 'bubblegum', sealedOn: 9 },
  { by: 'jules', ago: -120, hour: 22, body: 'the mixtape', tone: 'sky', sealedOn: 12 },
]

/** A few bars of somebody humming, near enough: a soft voice over a slow wobble, as a WAV file. */
function hum(which: number) {
  const rate = 16_000
  const TUNES = [[[196, 0.4], [247, 0.4], [294, 0.55], [0, 0.12], [294, 0.28], [330, 0.28], [294, 0.5], [247, 0.7], [0, 0.15], [220, 0.4], [247, 0.4], [220, 0.3], [196, 1]], [[262, 0.3], [262, 0.3], [330, 0.5], [0, 0.1], [294, 0.3], [262, 0.8]]]
  const notes = TUNES[which % TUNES.length]
  const seconds = notes.reduce((n, [, t]) => n + t, 0)
  const data = new Float32Array(Math.floor(seconds * rate))
  let phase = 0
  let at = 0
  for (const [hz, time] of notes) {
    const length = Math.floor(time * rate)
    for (let i = 0; i < length && at + i < data.length; i++) {
      const t = i / rate
      phase += (2 * Math.PI * hz * (1 + 0.008 * Math.sin(2 * Math.PI * 5.2 * t))) / rate
      const shape = Math.min(1, t / 0.06) * Math.min(1, (time - t) / 0.09)
      data[at + i] = hz ? 0.42 * shape * (Math.sin(phase) + 0.42 * Math.sin(2 * phase) + 0.2 * Math.sin(3 * phase) + 0.03 * (Math.random() - 0.5)) : 0
    }
    at += length
  }
  const wav = Buffer.alloc(44 + data.length * 2)
  wav.write('RIFF', 0), wav.writeUInt32LE(36 + data.length * 2, 4), wav.write('WAVEfmt ', 8), wav.writeUInt32LE(16, 16), wav.writeUInt16LE(1, 20), wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24), wav.writeUInt32LE(rate * 2, 28), wav.writeUInt16LE(2, 32), wav.writeUInt16LE(16, 34), wav.write('data', 36), wav.writeUInt32LE(data.length * 2, 40)
  data.forEach((x, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32000), 44 + i * 2))
  const step = Math.floor(data.length / 48)
  const peaks = Array.from({ length: 48 }, (_, i) => Math.min(1, Math.max(...data.subarray(i * step, (i + 1) * step)) * (1.25 + 0.3 * Math.sin(i * 1.7))))
  return { wav, seconds, peaks }
}

const at = (day: Day, hour: number) => new Date(`${day}T${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}:00`)

export async function seed() {
  const [taken] = await sql`select 1 from users where username = ${DEMO.username}`
  if (taken) return console.log('The demo is already in this database.')
  const today = localDay()
  const password = await hashPassword(DEMO.password)
  const ids = Object.fromEntries(Object.keys(CAST).map((who) => [who, newId()])) as Record<Who, string>
  const everyone = Object.keys(CAST) as Who[]
  for (const who of everyone) {
    const p = CAST[who]
    await sql`insert into users (id, username, name, bio, status, face, password, settings, created_at)
      values (${ids[who]}, ${who}, ${p.name}, ${p.bio}, ${p.status}, ${sql.json(p.face)}, ${password}, ${sql.json({ ghost: who === 'yuki' ? 'fuzzy' : 'live' })}, now() - interval '28 days')`
  }
  // Everybody is friends with everybody, but Sten, who has only just asked.
  for (const x of everyone)
    for (const y of everyone) {
      if (ids[x] >= ids[y]) continue
      const stranger = x === 'sten' || y === 'sten'
      if (stranger && x !== 'demo' && y !== 'demo') continue
      await sql`insert into friendships (a, b, asked_by, accepted_at) values (${ids[x]}, ${ids[y]}, ${stranger ? ids.sten : ids[x]}, ${stranger ? null : new Date(Date.now() - 20 * 86400_000)})`
    }

  const photos = new Map<string, string>()
  const posts = new Map<Draft, string>()
  for (const d of [...DRAFTS].sort((a, b) => b.ago - a.ago)) {
    const day = addDays(today, -d.ago)
    const sealed = d.sealedOn !== undefined
    // Today's posts are spread over the hours already gone, whatever time this runs at.
    const now = Date.now()
    const made = sealed ? at(addDays(today, -d.sealedOn!), 12) : d.ago === 0 ? new Date(now - (17 - d.hour) * 7 * 60_000) : at(day, d.hour)
    const id = newId(made.getTime())
    let mediaIds: string[] = []
    if (d.photo) {
      const key = `${d.by}:${d.photo}:${d.ago}`
      photos.set(key, (await saveImage(ids[d.by], await readFile(path.join(PHOTOS, `${d.photo}.webp`)))).id)
      mediaIds = [photos.get(key)!]
    } else if (d.hum !== undefined) {
      const { wav, seconds, peaks } = hum(d.hum)
      mediaIds = [(await saveAudio(ids[d.by], wav, seconds, peaks)).id]
    }
    await sql`insert into posts (id, author_id, kind, day, body, tone, media_ids, audience, place, lat, lng, options, opens_at, opened, created_at) values (
      ${id}, ${ids[d.by]}, ${d.photo ? 'photo' : d.hum !== undefined ? 'voice' : d.poll ? 'poll' : 'words'}, ${day}, ${d.body ?? ''}, ${d.tone ?? CAST[d.by].face.color}, ${mediaIds}, ${d.open ? 'everyone' : 'friends'},
      ${d.place ?? null}, ${d.at?.[0] ?? null}, ${d.at?.[1] ?? null}, ${d.poll ? sql.json(d.poll.map(([text]) => text)) : null}, ${sealed ? at(day, d.hour) : null}, ${!sealed}, ${made})`
    posts.set(d, id)
    let after = made.getTime()
    for (const [who, sticker, x, y, turn = 0] of d.stuck ?? [])
      await sql`insert into stickers (id, post_id, user_id, sticker, x, y, turn, size, created_at) values (${newId()}, ${id}, ${ids[who]}, ${sticker}, ${x}, ${y}, ${turn}, 1, ${new Date((after += 60_000))})`
    for (const [who, body] of d.says ?? [])
      await sql`insert into comments (id, post_id, author_id, body, created_at) values (${newId()}, ${id}, ${ids[who]}, ${body}, ${new Date((after += 90_000))})`
    if (d.poll) {
      const voters = everyone.filter((w) => w !== 'demo' && w !== 'sten')
      let next = 0
      for (const [choice, [, n]] of d.poll.entries())
        for (let i = 0; i < n && next < voters.length; i++) await sql`insert into votes (post_id, user_id, choice) values (${id}, ${ids[voters[next++]]}, ${choice})`
    }
  }

  for (const who of everyone) {
    if (who === 'sten') continue
    const [lat, lng] = CAST[who].at
    await sql`insert into spots (user_id, lat, lng, battery, charging, since, updated_at) values (${ids[who]}, ${lat}, ${lng}, ${0.15 + ((who.length * 37) % 80) / 100}, ${who === 'jules'}, ${new Date(Date.now() - (who.length * 23 + 11) * 60_000)}, ${new Date(Date.now() - who.length * 50_000)})`
  }

  const talk = async (people: Who[], title: string, lines: [Who, string, number, ('text' | 'boop' | 'photo' | 'voice')?, string?][]) => {
    const id = newId()
    const pair = people.length === 2 && !title
    await sql`insert into chats (id, is_group, title, pair, last_at) values (${id}, ${!pair}, ${title}, ${pair ? people.map((w) => ids[w]).sort().join(':') : null}, ${new Date(Date.now() - lines.at(-1)![2] * 60_000)})`
    await sql`insert into chat_people ${sql(people.map((who) => ({ chat_id: id, user_id: ids[who], read_at: new Date(Date.now() - (who === 'demo' ? 9 : 1) * 60_000) })))}`
    for (const [who, body, ago, kind = 'text', extra] of lines) {
      const made = new Date(Date.now() - ago * 60_000)
      let media: string | null = null
      if (kind === 'photo') media = (await saveImage(ids[who], await readFile(path.join(PHOTOS, `${extra}.webp`)))).id
      if (kind === 'voice') {
        const h = hum(1)
        media = (await saveAudio(ids[who], h.wav, h.seconds, h.peaks)).id
      }
      const mid = newId(made.getTime())
      await sql`insert into messages (id, chat_id, author_id, kind, body, media_id, created_at) values (${mid}, ${id}, ${ids[who]}, ${kind}, ${body}, ${media}, ${made})`
      if (kind === 'text' && extra) await sql`insert into message_reactions (message_id, user_id, emoji) values (${mid}, ${ids[people.find((w) => w !== who)!]}, ${extra})`
    }
  }
  await talk(['demo', 'dani'], '', [['dani', 'you up?', 190], ['demo', 'define up', 188], ['dani', 'vertical', 187, 'text', '😂'], ['demo', 'then no', 186], ['dani', '', 40, 'photo', 'scooter'], ['dani', 'talk me out of it', 39], ['demo', 'where would you even park it', 31], ['dani', 'your hallway', 30], ['demo', 'absolutely', 12, 'text', '❤️'], ['dani', '🛵🛵', 6], ['dani', 'bridge at 6?', 4]])
  await talk(['demo', 'lola', 'bea', 'ines', 'tomasz'], 'cake committee', [['lola', 'bea turns 30 on the 14th. act normal', 2900], ['bea', 'i’m literally in this chat', 2890, 'text', '😂'], ['lola', 'ACT NORMAL', 2889], ['tomasz', 'chocolate. not a discussion', 300], ['ines', 'discussion', 290], ['tomasz', '', 240, 'photo', 'brownies'], ['ines', 'ok not a discussion', 236, 'text', '🫡'], ['demo', 'i can do candles', 120], ['lola', 'how many', 5], ['lola', 'robin. how many.', 3]])
  await talk(['demo', 'ines'], '', [['ines', 'where was that coffee', 500], ['demo', 'come tomorrow and find out', 480], ['ines', '', 60, 'voice'], ['demo', 'was that a yawn', 55], ['ines', 'it was a yes', 50, 'text', '💛']])
  await talk(['demo', 'hank'], '', [['hank', '', 1500, 'photo', 'kitten'], ['hank', 'name suggestions. go', 1499], ['demo', 'kevin', 1490], ['hank', 'kevin it is', 1480, 'text', '👑']])
  await talk(['demo', 'jules'], '', [['jules', 'got the record in. it’s under the counter', 4300], ['demo', 'you’re the best', 4290, 'text', '🎧'], ['jules', 'i know', 4280]])

  const note = (kind: string, who: Who, ago: number, post?: Draft, detail = '') =>
    sql`insert into activity (id, user_id, actor_id, kind, post_id, detail, created_at) values (${newId()}, ${ids.demo}, ${ids[who]}, ${kind}, ${post ? posts.get(post)! : null}, ${detail}, ${new Date(Date.now() - ago * 60_000)})`
  const latte = DRAFTS.find((d) => d.photo === 'latte')!
  await note('sticker', 'jules', 700, latte, 'cool')
  await note('comment', 'ines', 690, latte, 'where!!')
  await note('sticker', 'ines', 688, latte, 'yes')
  await note('boop', 'marcus', 95)
  await note('friend_ask', 'sten', 20)
  await sql`update users set activity_read_at = now() - interval '2 hours' where id = ${ids.demo}`

  const credits = JSON.parse(await readFile(path.join(PHOTOS, 'credits.json'), 'utf8'))
  console.log(`Seeded ${everyone.length} people and ${DRAFTS.length} posts (${credits.length} photos, CC BY 2.0: see server/demo/photos/credits.json).`)
  console.log(`Sign in as ${DEMO.username} / ${DEMO.password}`)
}
