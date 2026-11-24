import { guard } from '@/lib/admin-auth'
import { ensureSeed, pushBroadcast } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Envia uma notificação push para todos os navegadores das lojas (v1.9.8.10). */
export async function POST(req: Request) {
  const g = await guard()
  if (g) return g
  await ensureSeed()
  const body = (await req.json().catch(() => ({}))) as {
    titulo?: string
    msg?: string
    link?: string
  }
  const titulo = String(body.titulo || '').trim().slice(0, 60)
  if (!titulo) return Response.json({ error: 'Escreva o título da notificação.' }, { status: 400 })
  const msg = String(body.msg || '').trim().slice(0, 220)
  const link = String(body.link || '').trim().slice(0, 300)
  const r = await pushBroadcast({ title: titulo, body: msg, link: link || undefined })
  return Response.json(r)
}
