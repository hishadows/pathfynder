import { saveDevice } from './api'

// Same public key as js/pf-notify-v5.js
const VAPID_PUBLIC_KEY = 'BA2X9v-sHMCnYlNdGbFTpMPRjIvB5kWhe11g_fEnExlftkrYrV-PmIBhHbmY07u44xrFq2Y4fB6Bp0EVk8EMwQg'

/** Why alerts cannot work here, or null when they can. */
export function pushProblem(): string | null {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (ios && !standalone) return 'Add Pathy HQ to your home screen first, then turn alerts on'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'This browser cannot show alerts'
  return null
}

export async function currentEndpoint(): Promise<string | null> {
  if (pushProblem()) return null
  try {
    const reg = await navigator.serviceWorker.getRegistration('/')
    return (await reg?.pushManager.getSubscription())?.endpoint ?? null
  } catch { return null }
}

function keyBytes(base64: string) {
  const raw = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Turning off only marks this device off for HQ: the push subscription is shared with the public site. */
export async function setDeviceAlerts(on: boolean): Promise<string> {
  if (on && (await Notification.requestPermission()) !== 'granted') throw new Error('Alerts are blocked for this site in your browser settings')
  await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub && on) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) })
  if (!sub) return ''
  const json = sub.toJSON()
  await saveDevice(sub.endpoint, json.keys?.p256dh ?? '', json.keys?.auth ?? '', on)
  return sub.endpoint
}
