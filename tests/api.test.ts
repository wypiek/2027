import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { addDays, localDay } from '../shared/days'
import { befriend, join, type Someone, start } from './server'

let server: Awaited<ReturnType<typeof start>>
let ana: Someone
let bo: Someone
let cy: Someone
const today = localDay()
const words = (body: string, more: object = {}) => ({ kind: 'words', day: today, body, audience: 'friends', ...more })

beforeAll(async () => {
  server = await start()
  ;[ana, bo, cy] = await Promise.all(['ana', 'bo', 'cy'].map((u) => join(server.base, u)))
  await befriend(ana, bo)
}, 40_000)
afterAll(() => server?.stop())

describe('the door', () => {
  it('knows you by your cookie, and lets go of you', async () => {
    const dee = await join(server.base, 'dee')
    expect((await dee.get('/me')).body.person?.username ?? (await dee.get('/me')).body.username).toBe('dee')
    await dee.post('/auth/logout')
    expect((await dee.get('/me')).status).toBe(401)
    expect((await dee.post('/auth/login', { username: 'dee', password: 'wrong-one' })).status).toBe(403)
    expect((await dee.post('/auth/login', { username: 'DEE', password: 'password1' })).status).toBeLessThan(300)
    expect((await dee.get('/me')).status).toBe(200)
  })
  it('has one of each username', async () => {
    await expect(join(server.base, 'ana')).rejects.toThrow(/taken/i)
    await expect(join(server.base, 'admin')).rejects.toThrow()
  })
  it('refuses what another site sends', async () => {
    expect((await ana.call('POST', '/activity/read', undefined, { origin: 'https://elsewhere.example' })).status).toBe(403)
  })
  it('shows nothing to somebody signed out', async () => {
    for (const url of ['/me', '/calendar?scope=friends', '/chats', '/map', '/friends', '/activity']) expect((await fetch(`${server.base}/api${url}`)).status, url).toBe(401)
  })
})

describe('posts', () => {
  it('for friends stay with friends', async () => {
    const { body: post } = await ana.post('/posts', words('between us'))
    expect((await bo.get(`/posts/${post.id}`)).body.body).toBe('between us')
    expect((await cy.get(`/posts/${post.id}`)).status).toBe(404)
    expect((await fetch(`${server.base}/api/posts/${post.id}`)).status).toBe(404)
    expect((await cy.get('/search?q=between')).body).toEqual([])
    expect((await cy.post(`/posts/${post.id}/comments`, { body: 'hey' })).status).toBe(404)
    expect((await cy.post(`/posts/${post.id}/stickers`, { sticker: 'heart', x: 0.5, y: 0.5, turn: 0, size: 1 })).status).toBe(404)
  })
  it('for everyone can be read by anybody', async () => {
    const { body: post } = await ana.post('/posts', words('hello world', { audience: 'everyone' }))
    expect((await cy.get(`/posts/${post.id}`)).body.body).toBe('hello world')
    expect((await fetch(`${server.base}/api/posts/${post.id}`)).status).toBe(200)
  })
  it('are only taken down by whoever posted them', async () => {
    const { body: post } = await ana.post('/posts', words('mine'))
    expect((await bo.del(`/posts/${post.id}`)).status).toBe(403)
    expect((await ana.del(`/posts/${post.id}`)).status).toBeLessThan(300)
    expect((await ana.get(`/posts/${post.id}`)).status).toBe(404)
  })
  it('take eight stickers from one person, and no more', async () => {
    const { body: post } = await ana.post('/posts', words('stick it'))
    const one = { sticker: 'heart', x: 0.5, y: 0.5, turn: 0, size: 1 }
    for (let i = 0; i < 8; i++) expect((await bo.post(`/posts/${post.id}/stickers`, one)).status).toBeLessThan(300)
    expect((await bo.post(`/posts/${post.id}/stickers`, one)).status).toBeGreaterThanOrEqual(400)
    expect((await ana.post(`/posts/${post.id}/stickers`, { ...one, sticker: 'nonsense' })).status).toBe(400)
  })
  it('count one vote each', async () => {
    const { body: post } = await ana.post('/posts', { kind: 'poll', day: today, body: 'tea?', options: ['yes', 'no'], audience: 'friends' })
    await bo.post(`/posts/${post.id}/vote`, { choice: 0 })
    await bo.post(`/posts/${post.id}/vote`, { choice: 1 })
    const seen = (await bo.get(`/posts/${post.id}`)).body
    expect(seen.poll.options.map((o: { votes: number }) => o.votes).reduce((a: number, b: number) => a + b)).toBe(1)
  })
})

describe('capsules', () => {
  it('say nothing of what is in them until they open', async () => {
    const day = addDays(today, 3)
    const { body: made } = await ana.post('/posts', words('the secret', { day, opensAt: new Date(Date.now() + 3 * 864e5).toISOString() }))
    for (const url of [`/posts/${made.id}`, `/days/${day}?scope=friends`, '/search?q=secret', `/u/ana/posts`, '/calendar?scope=friends']) expect(JSON.stringify((await bo.get(url)).body), url).not.toContain('the secret')
    expect((await bo.get(`/posts/${made.id}`)).body.sealed).toBe(true)
    await server.sql`update posts set opens_at = now() - interval '1 second' where id = ${made.id}`
    await expect.poll(async () => (await bo.get(`/posts/${made.id}`)).body.body, { timeout: 8000, interval: 200 }).toBe('the secret')
  }, 12_000)
  it('cannot be sealed for a moment that has been', async () => {
    expect((await ana.post('/posts', words('late', { opensAt: new Date(Date.now() - 1000).toISOString() }))).status).toBe(400)
  })
})

describe('the map', () => {
  const at = { lat: 40.7231, lng: -73.9987, battery: 0.5 }
  const see = async (who: Someone) => (await who.get('/map')).body.spots.find((s: { person: { id: string } }) => s.person.id === ana.id)
  it('hides a ghost, blurs a rough place, and shows a live one to friends only', async () => {
    expect((await ana.put('/spot', at)).status).toBe(403)
    await ana.patch('/me', { settings: { ghost: 'live' } })
    expect((await ana.put('/spot', at)).status).toBeLessThan(300)
    expect((await see(bo)).lat).toBeCloseTo(at.lat, 4)
    expect(await see(cy)).toBeUndefined()
    await ana.patch('/me', { settings: { ghost: 'fuzzy' } })
    const rough = await see(bo)
    expect(rough.fuzzy).toBe(true)
    expect(Math.abs(rough.lat - at.lat) + Math.abs(rough.lng - at.lng)).toBeGreaterThan(0.0001)
    await ana.patch('/me', { settings: { ghost: 'ghost' } })
    expect(await see(bo)).toBeUndefined()
  })
})

describe('chats', () => {
  it('are closed to anybody who is not in them', async () => {
    const { body: chat } = await ana.post('/chats', { people: [bo.id] })
    const { body: message } = await ana.post(`/chats/${chat.id}/messages`, { kind: 'text', body: 'psst' })
    expect((await bo.get(`/chats/${chat.id}/messages`)).body.messages.at(-1).body).toBe('psst')
    expect((await cy.get(`/chats/${chat.id}/messages`)).status).toBe(404)
    expect((await cy.post(`/chats/${chat.id}/messages`, { kind: 'text', body: 'let me in' })).status).toBe(404)
    expect((await cy.post(`/messages/${message.id}/react`, { emoji: '🔥' })).status).toBe(404)
    expect((await bo.del(`/messages/${message.id}`)).status).toBeGreaterThanOrEqual(400)
  })
  it('need a friend at the other end', async () => {
    expect((await cy.post('/chats', { people: [ana.id] })).status).toBeGreaterThanOrEqual(400)
  })
  it('arrive without asking', async () => {
    const { body: chat } = await ana.post('/chats', { people: [bo.id] })
    const socket = new WebSocket(`${server.base.replace('http', 'ws')}/ws`, { headers: { cookie: bo.cookie(), origin: server.base } })
    const heard = new Promise<string>((resolve, reject) => {
      socket.on('message', (raw) => {
        const e = JSON.parse(String(raw))
        if (e.t === 'message') resolve(e.message.body)
      })
      socket.on('error', reject)
    })
    await new Promise((r) => socket.once('open', r))
    await new Promise((r) => setTimeout(r, 200))
    await ana.post(`/chats/${chat.id}/messages`, { kind: 'text', body: 'now' })
    expect(await heard).toBe('now')
    socket.close()
  })
  it('do not open a line for somebody signed out', async () => {
    const socket = new WebSocket(`${server.base.replace('http', 'ws')}/ws`)
    await expect(new Promise((resolve, reject) => (socket.on('open', resolve), socket.on('error', reject)))).rejects.toThrow()
  })
})

describe('people', () => {
  it('who are blocked are gone, both ways', async () => {
    const [eve, flo] = await Promise.all([join(server.base, 'eve'), join(server.base, 'flo')])
    await befriend(eve, flo)
    const { body: post } = await eve.post('/posts', words('open to all', { audience: 'everyone' }))
    await eve.post(`/blocks/${flo.id}`)
    expect((await flo.get(`/posts/${post.id}`)).status).toBe(404)
    expect((await flo.get('/u/eve')).status).toBe(404)
    expect((await flo.post(`/boop/${eve.id}`)).status).toBeGreaterThanOrEqual(400)
    expect((await flo.post(`/friends/${eve.id}`)).status).toBeGreaterThanOrEqual(400)
  })
  it('take everything with them when they leave', async () => {
    const gus = await join(server.base, 'gus')
    const { body: post } = await gus.post('/posts', words('bye', { audience: 'everyone' }))
    expect((await gus.del('/me', { password: 'not it at all' })).status).toBeGreaterThanOrEqual(400)
    expect((await gus.del('/me', { password: 'password1' })).status).toBeLessThan(300)
    expect((await ana.get(`/posts/${post.id}`)).status).toBe(404)
    expect((await ana.get('/u/gus')).status).toBe(404)
  })
})

describe('uploads', () => {
  it('have to be what they say they are', async () => {
    const form = new FormData()
    form.set('file', new File(['<script>alert(1)</script>'], 'cat.png', { type: 'image/png' }))
    expect((await ana.post('/media', form)).status).toBe(415)
  })
})

it('only ever calls real push services', async () => {
  const at = (endpoint: string) => ana.post('/me/push', { endpoint, keys: { p256dh: 'x', auth: 'y' } }).then((r) => r.status)
  expect(await at('https://fcm.googleapis.com/fcm/send/abc')).toBe(204)
  for (const bad of ['https://127.0.0.1/x', 'https://db:5432/', 'https://fcm.googleapis.com.evil.example/x', 'http://fcm.googleapis.com/x', 'https://evilfcm.googleapis.com/x']) expect(await at(bad), bad).toBe(400)
})

it('keeps the reports to whoever looks after the place', async () => {
  expect((await ana.get('/admin/reports')).status).toBe(404)
})
