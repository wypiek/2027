import { api } from './api'

export const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const current = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null
export const pushing = async () => canPush && Notification.permission === 'granted' && Boolean(await current())

export async function startPush() {
  if ((await Notification.requestPermission()) !== 'granted') return false
  await navigator.serviceWorker.register('/sw.js')
  const worker = await navigator.serviceWorker.ready
  const { key } = await api.pushKey()
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const sub = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }))
  await api.pushOn(sub.toJSON())
  return true
}
export async function stopPush() {
  const sub = await current()
  if (!sub) return
  await api.pushOff(sub.endpoint)
  await sub.unsubscribe()
}
