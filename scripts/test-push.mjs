/* Teste E2E do push de promoção (v1.9.8.10):
   1) abre o app da loja com permissão de notificação concedida
   2) ativa os avisos (🔔) → inscreve no /api/lic/push/subscribe
   3) loga no admin e dispara o broadcast
   4) espera o push chegar e lista as notificações exibidas pelo service worker */
import { chromium } from 'playwright'

const BASE = 'http://localhost:3000'

const run = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ permissions: ['notifications'] })
  const page = await ctx.newPage()
  await page.goto(BASE + '/app.html')
  await page.waitForTimeout(6000) // pubinfo + VAPID + SW

  const ativar = await page.evaluate(
    () => new Promise((res) => window.__negretsPushAtivar((r) => res(r)))
  )
  console.log('ATIVAR:', JSON.stringify(ativar))
  if (!ativar.ok) {
    await browser.close()
    process.exit(1)
  }

  const bc = await page.evaluate(async () => {
    const l = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'Negrets@2026' }),
    })
    const p = await fetch('/api/admin/push-broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'BLACK FRIDAY ✦ TESTE PUSH',
        msg: 'Chegou a notificação de teste no celular da loja!',
        link: '',
      }),
    })
    return { login: l.status, push: await p.json() }
  })
  console.log('BROADCAST:', JSON.stringify(bc))

  await page.waitForTimeout(4000) // o push chega pela FCM
  const notifs = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    const ns = reg ? await reg.getNotifications() : []
    return ns.map((n) => ({ title: n.title, body: n.body, link: n.data && n.data.link }))
  })
  console.log('NOTIFICAÇÕES EXIBIDAS NO APARELHO:', JSON.stringify(notifs))
  await browser.close()
  if (notifs.length > 0 && bc.push && bc.push.sent > 0) {
    console.log('✓ PUSH E2E OK — notificação real chegou no navegador da loja')
    process.exit(0)
  }
  console.log('✗ push falhou')
  process.exit(1)
}

run()
