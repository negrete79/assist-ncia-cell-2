import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

/** Histórico de pagamentos. */
export async function GET(req: Request) {
  const g = await guard()
  if (g) return g

  const url = new URL(req.url)
  const status = url.searchParams.get('status') || ''
  const q = (url.searchParams.get('q') || '').trim().toLowerCase()

  const payments = await db.payment.findMany({
    include: { store: true },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })

  const filtered = payments.filter((p) => {
    if (status && p.status !== status) return false
    if (q) {
      const hay = `${p.store?.name || ''} ${p.store?.whatsapp || ''} ${p.id} ${p.mpPaymentId || ''} ${p.planLabel || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  return Response.json({
    payments: filtered.map((p) => ({
      id: p.id,
      storeId: p.storeId,
      store: p.store?.name || '—',
      whatsapp: p.store?.whatsapp || null,
      amount: p.amount,
      status: p.status,
      origin: p.origin,
      planLabel: p.planLabel,
      mpPaymentId: p.mpPaymentId,
      hasQr: !!p.qrBase64,
      copiaCola: p.copiaCola,
      createdAt: p.createdAt.toISOString(),
      approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
    })),
  })
}
