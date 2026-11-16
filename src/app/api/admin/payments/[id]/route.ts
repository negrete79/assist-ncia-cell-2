import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { settlePayment, logEvent } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Exclui um pagamento com segurança: só PENDING / REJECTED. Aprovado nunca exclui. */
async function deletePayment(id: string) {
  const pay = await db.payment.findUnique({ where: { id } })
  if (!pay) return Response.json({ error: 'Pagamento não encontrado.' }, { status: 404 })

  if (pay.status === 'approved') {
    return Response.json(
      { error: 'Pagamento aprovado não pode ser excluído.' },
      { status: 409 }
    )
  }

  if (pay.status !== 'pending' && pay.status !== 'rejected') {
    return Response.json(
      { error: 'Este pagamento não pode ser excluído.' },
      { status: 409 }
    )
  }

  await db.payment.delete({ where: { id } })
  await logEvent(
    pay.storeId,
    'exclusao',
    `Pagamento excluído pelo admin — R$ ${Number(pay.amount).toFixed(2)} (${pay.status})`
  )

  return Response.json({ ok: true, deletedId: id })
}

/** Ações sobre um pagamento: simular aprovação (somente MODO DEMO), buscar QR ou excluir. */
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

  if (body.action === 'delete') {
    return deletePayment(id)
  }

  return Response.json({ error: 'Ação desconhecida.' }, { status: 400 })
}/** DELETE /api/admin/payments/[id] — usado pelo botão 🗑️ EXCLUIR do painel */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g) return g

  const { id } = await ctx.params
  return deletePayment(id)
}
