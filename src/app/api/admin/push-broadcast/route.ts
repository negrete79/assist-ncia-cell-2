import { guard } from '@/lib/admin-auth'
import { ensureSeed, pushBroadcast } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Envia uma notificação push para todos os navegadores das lojas (v1.9.8.11). */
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
  try {
    const r = await pushBroadcast({ title: titulo, body: msg, link: link || undefined })
    return Response.json(r)
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e)
    console.error('[push-broadcast] falhou:', m)
    /* banco sem a tabela de inscrições (deploy antigo) → instrução clara */
    if (/does not exist in the current database|P2021|no such table/i.test(m)) {
      return Response.json(
        {
          error:
            'O banco ainda não tem a tabela de inscrições (PushSub) — faça um novo deploy deste projeto que o build cria a tabela, e tente de novo.',
        },
        { status: 500 }
      )
    }
    return Response.json(
      { error: 'Falha no envio: ' + m.slice(0, 200) },
      { status: 500 }
    )
  }
}
