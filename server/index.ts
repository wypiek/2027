import type { Server } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { compress } from 'hono/compress'
import { HTTPException } from 'hono/http-exception'
import { redis } from './bus'
import { migrate, sql } from './db'
import { CAPSULE_TICK, HOST, PORT, PROD, WEB_DIR } from './env'
import { live } from './live'
import { files, uploads } from './media'
import { admin } from './routes/admin'
import { auth, me } from './routes/account'
import { chats } from './routes/chats'
import { map } from './routes/map'
import { openCapsules, posts } from './routes/posts'
import { people } from './routes/people'
import { postFor } from './views'

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://tiles.openfreemap.org",
  "media-src 'self' blob:",
  "connect-src 'self' data: blob: https://tiles.openfreemap.org",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const app = new Hono()
app.onError((error, c) => {
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status)
  console.error(error)
  return c.json({ error: 'Something broke on our side. Try that again.' }, 500)
})

app.use(async (c, next) => {
  // Nothing that changes anything may come from another site's page.
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origin = c.req.header('origin')
    if (origin && new URL(origin).host !== (c.req.header('x-forwarded-host') ?? c.req.header('host'))) return c.json({ error: 'That came from somewhere else.' }, 403)
  }
  await next()
  c.header('x-content-type-options', 'nosniff')
  c.header('referrer-policy', 'strict-origin-when-cross-origin')
  c.header('permissions-policy', 'geolocation=(self), microphone=(self), camera=(self)')
  if (PROD) c.header('content-security-policy', CSP)
})

const api = new Hono()
  .get('/health', async (c) => {
    await Promise.all([sql`select 1`, redis.ping()])
    return c.json({ ok: true })
  })
  .route('/auth', auth)
  .route('/me', me)
  .route('/media', uploads)
  .route('/admin', admin)
  .route('/', posts)
  .route('/', people)
  .route('/', chats)
  .route('/', map)
  .all('*', (c) => c.json({ error: 'Nothing here.' }, 404))
app.use('/api/*', async (c, next) => {
  await next()
  c.header('cache-control', 'no-store')
})
app.route('/api', api)
app.route('/media', files)

if (PROD) {
  const html = await readFile(path.join(WEB_DIR, 'index.html'), 'utf8')
  const escape = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)
  app.use(compress())
  app.get('/assets/*', serveStatic({ root: WEB_DIR, onFound: (_path, c) => c.header('cache-control', 'public, max-age=31536000, immutable') }))
  app.get('/assets/*', (c) => c.notFound())
  app.get('*', serveStatic({ root: WEB_DIR, rewriteRequestPath: (p) => (p === '/' ? '/-' : p) }))
  // A link to a public post unfolds into that post wherever it is pasted.
  app.get('/p/:id', async (c, next) => {
    const post = await postFor(null, c.req.param('id')).catch(() => null)
    if (!post || post.sealed) return next()
    const base = `${c.req.header('x-forwarded-proto') ?? 'http'}://${c.req.header('host')}`
    const picture = post.media.find((m) => m.kind === 'image')
    const tags = [`<meta property="og:title" content="${escape(post.author.name)} on 2027">`, `<meta property="og:description" content="${escape(post.body || post.place?.name || 'a day in 2027')}">`]
    if (picture) tags.push(`<meta property="og:image" content="${base}${picture.url}"><meta name="twitter:card" content="summary_large_image">`)
    return c.html(html.replace('</head>', `${tags.join('')}</head>`))
  })
  app.get('*', (c) => c.html(html, 200, { 'cache-control': 'no-cache' }))
}

await migrate()
const server = serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => console.log(`2027 is up on http://${info.address}:${info.port}`)) as Server
await live(server)

const tick = setInterval(() => void openCapsules().catch((error) => console.error('capsules:', error)), CAPSULE_TICK)
const sweep = setInterval(() => void sql`delete from sessions where expires_at < now()`.catch(() => {}), 3600_000)

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    clearInterval(tick)
    clearInterval(sweep)
    server.close()
    setTimeout(() => process.exit(0), 1500).unref()
    void Promise.all([sql.end({ timeout: 1 }), redis.quit()]).finally(() => process.exit(0))
  })
