import { db } from '@/lib/db'
import { getMp, settlePayment, logEvent } from '@/lib/lic'
import { mpGetPayment } from '@/lib/mp'

export const dynamic = 'force-dynamic'

/**
 * Webhook do Mercado Pago — notifica pagamentos aprovados.
 * Configure no painel MP: Integrações → Webhooks → URL de notificação.
 */
async function handle(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url)
    const body = (await req.json().catch(() => ({}))) as {
      type?: string
      action?: string
      data?: { id?: string | number }
      id?: string | number
    }
    const mpId =
      (body.data?.id != null && String(body.data.id)) ||
      (body.id != null && String(body.id)) ||
      url.searchParams.get('data.id') ||
      url.searchParams.get('id') ||
      ''
    if (!mpId) return Response.json({ received: true })

    const mp = await getMp()
    if (!mp.token) {
      await logEvent(null, 'webhook', `MP ${mpId}: recebido sem token configurado`)
      return Response.json({ received: true })
    }

    const payment = await mpGetPayment(mp.token, mpId)
    if (!payment) return Response.json({ received: true })

    const extRef = payment.external_reference || ''
    const local = extRef
      ? await db.payment.findUnique({ where: { id: extRef } })
      : await db.payment.findFirst({ where: { mpPaymentId: mpId }, orderBy: { createdAt: 'desc' } })

    if (!local) {
      await logEvent(null, 'webhook', `MP ${mpId}: pagamento sem cobrança local correspondente`)
      return Response.json({ received: true })
    }

    if (payment.status === 'approved') {
      await settlePayment(local.id)
      await logEvent(local.storeId, 'pagamento', `Aprovado via webhook MP (${mpId})`)
    } else if (payment.status === 'cancelled' || payment.status === 'rejected') {
      await db.payment.update({ where: { id: local.id }, data: { status: payment.status } })
    }
    return Response.json({ received: true })
  } catch {
    // MP repete o envio em caso de erro — sempre 200 para não poluir as tentativas
    return Response.json({ received: true })
  }
}

export async function POST(req: Request) {
  return handle(req)
}

export async function GET(req: Request) {
  return handle(req)
}
