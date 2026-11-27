import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { storeStateHealed } from '@/lib/lic'

export const dynamic = 'force-dynamic'

const DAY = 86_400_000

/** Números do dashboard + listas de atenção. */
export async function GET() {
  const g = await guard()
  if (g) return g

  const stores = await db.store.findMany({ orderBy: { createdAt: 'desc' } })
  const payments = await db.payment.findMany({ include: { store: true }, orderBy: { createdAt: 'desc' } })
  const now = Date.now()
  const startOfMonth = new Date()
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)

  let licensed = 0
  let trial = 0
  let locked = 0
  let blocked = 0
  let expiring = 0
  const expiringList: Array<{
    id: string
    name: string
    whatsapp: string | null
    until: string
    daysLeft: number
    kind: string
  }> = []

  for (const s of stores) {
    const st = await storeStateHealed(s)
    if (st.mode === 'licensed') {
      licensed++
      if (st.daysLeft != null && st.daysLeft <= 7) {
        expiring++
        expiringList.push({
          id: s.id,
          name: s.name || 'Sem nome',
          whatsapp: s.whatsapp,
          until: st.untilIso as string,
          daysLeft: st.daysLeft,
          kind: 'Licença',
        })
      }
    } else if (st.mode === 'trial') {
      trial++
      if ((st.daysLeft ?? 99) <= 7) {
        expiring++
        expiringList.push({
          id: s.id,
          name: s.name || 'Sem nome',
          whatsapp: s.whatsapp,
          until: st.untilIso as string,
          daysLeft: st.daysLeft ?? 0,
          kind: 'Trial',
        })
      }
    } else if (st.reason === 'blocked') {
      blocked++
    } else {
      locked++
    }
  }

  const approved = payments.filter((p) => p.status === 'approved')
  const revenueTotal = approved.reduce((a, p) => a + p.amount, 0)
  const revenueMonth = approved
    .filter((p) => p.approvedAt && p.approvedAt.getTime() >= startOfMonth.getTime())
    .reduce((a, p) => a + p.amount, 0)

  const events = await db.event.findMany({ include: { store: true }, orderBy: { createdAt: 'desc' }, take: 12 })

  return Response.json({
    totals: {
      stores: stores.length,
      licensed,
      trial,
      expiring,
      locked,
      blocked,
      revenueMonth,
      revenueTotal,
      paymentsApproved: approved.length,
      paymentsPending: payments.filter((p) => p.status === 'pending').length,
    },
    expiring: expiringList.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 10),
    recentPayments: payments.slice(0, 8).map((p) => ({
      id: p.id,
      store: p.store?.name || '—',
      amount: p.amount,
      status: p.status,
      origin: p.origin,
      createdAt: p.createdAt.toISOString(),
    })),
    events: events.map((e) => ({
      id: e.id,
      type: e.type,
      detail: e.detail,
      store: e.store?.name || null,
      createdAt: e.createdAt.toISOString(),
    })),
    now: new Date(now).toISOString(),
  })
}
