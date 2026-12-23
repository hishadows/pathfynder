import { fetchWa } from './api'

export const GET_DRIVERS_LINK = 'https://wa.me/916356600421?text=START'

/** The tab is opened inside the tap (or browsers block it), then pointed at the chat. The number is never shown or kept. */
export async function openWhatsApp(ref: string): Promise<boolean> {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  try {
    const { url } = await fetchWa(ref)
    if (!url) { tab?.close(); return false }
    if (tab) tab.location.href = url
    else location.href = url
    return true
  } catch {
    tab?.close()
    return false
  }
}

export function copyAndOpenWhatsApp(text: string) {
  void navigator.clipboard?.writeText(text).catch(() => {})
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
}
