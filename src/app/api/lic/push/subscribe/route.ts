import { db } from '@/lib/db'
import { ensureSeed } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Inscrição de push do navegador de uma loja (Web Push — v1.9.8.10). */
export async function POST(req: Request) {
  await ensureSeed()
  const body = (await req.json().catch(() => null)) as {
    endpoint?: string
    keys?: { p256dh?: string; auth?: string }
    loja?: string
  } | null
  if (!body || !body.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
    return Response.json({ error: 'Inscrição inválida.' }, { status: 400 })
  }
  const endpoint = body.endpoint.slice(0, 500)
  const keys = JSON.stringify({ p256dh: body.keys.p256dh, auth: body.keys.auth })
  const loja = (body.loja || '').slice(0, 60) || null
  await db.pushSub.upsert({ where: { endpoint }, create: { endpoint, keys, loja }, update: { keys, loja } })
  return Response.json({ ok: true })
}
