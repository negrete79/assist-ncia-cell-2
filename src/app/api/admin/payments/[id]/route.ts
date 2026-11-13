import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { settlePayment, logEvent } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Ações sobre um pagamento: simular aprovação (somente MODO DEMO) ou buscar QR. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g) return g

  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { action?: string }
  const pay = await db.payment.findUnique({ where: { id } })
  if (!pay) return Response.json({ error: 'Pagamento não encontrado.' }, { status: 404 })

  if (body.action === 'simulate') {
    if (pay.origin !== 'demo') {
      return Response.json({ error: 'Simulação disponível apenas em MODO DEMO.' }, { status: 400 })
    }
    if (pay.status !== 'pending') {
      return Response.json({ error: 'Este pagamento já foi processado.' }, { status: 409 })
    }
    const r = await settlePayment(pay.id)
    await logEvent(pay.storeId, 'pagamento', 'Pagamento DEMO simulado/aprovado pelo admin')
    return Response.json({ ok: true, licensedUntil: r?.store?.licensedUntil ?? null })
  }

  if (body.action === 'getQr') {
    return Response.json({ ok: true, qrBase64: pay.qrBase64, copiaCola: pay.copiaCola })
  }

  return Response.json({ error: 'Ação desconhecida.' }, { status: 400 })
}
