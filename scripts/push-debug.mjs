/* Debug: inscrição de push num contexto PERSISTENTE (incognito bloqueia o Push API no Chrome). */
import { chromium } from 'playwright'

const b = await chromium.launchPersistentContext('/tmp/pw-push-profile', { headless: true })
await b.grantPermissions(['notifications'], { origin: 'http://localhost:3000' })
const p = await b.newPage()
p.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE:', m.text().slice(0, 150))
})
await p.goto('http://localhost:3000/app.html')
await p.waitForTimeout(6000)
const r = await p.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) return { err: 'sem SW' }
  try {
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: (() => {
        const b = window.NEGRETS_VAPID.replace(/-/g, '+').replace(/_/g, '/')
        const pad = b + '==='.slice((b.length + 3) % 4)
        const raw = atob(pad)
        const a = new Uint8Array(raw.length)
        for (let i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i)
        return a
      })(),
    })
    return { ok: sub.endpoint.slice(0, 60) }
  } catch (e) {
    return { err: String((e && e.message) || e).slice(0, 200) }
  }
})
console.log('RESULTADO:', JSON.stringify(r))
await b.close()
