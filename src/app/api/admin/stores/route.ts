import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { storeStateHealed } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Lista de lojas com estado calculado e contagem de pagamentos. */
export async function GET(req: Request) {
  const g = await guard()
  if (g) return g

  const url = new URL(req.url)
  const q = (url.searchParams.get('q') || '').trim().toLowerCase()

  const stores = await db.store.findMany({
    orderBy: [{ lastSeen: 'desc' }],
    include: { _count: { select: { payments: true } } },
  })

  const norm = (v: string | null) => (v || '').toLowerCase()
  const filtered = q
    ? stores.filter(
        (s) =>
          norm(s.name).includes(q) ||
          norm(s.whatsapp).includes(q) ||
          norm(s.cnpj).includes(q) ||
          norm(s.deviceId).includes(q) ||
          norm(s.licenseKey).includes(q),
      )
    : stores

  return Response.json({
    stores: await Promise.all(filtered.map(async (s) => {
      const st = await storeStateHealed(s)
      return {
        id: s.id,
        name: s.name,
        whatsapp: s.whatsapp,
        cnpj: s.cnpj,
        deviceId: s.deviceId,
        status: s.status,
        mode: st.mode,
        reason: st.reason ?? null,
        daysLeft: st.daysLeft ?? null,
        untilIso: st.untilIso,
        trialStart: s.trialStart.toISOString(),
        trialEnd: s.trialEnd.toISOString(),
        licensedUntil: s.licensedUntil ? s.licensedUntil.toISOString() : null,
        licenseKey: s.licenseKey,
        planNote: s.planNote,
        lastSeen: s.lastSeen.toISOString(),
        createdAt: s.createdAt.toISOString(),
        paymentsCount: s._count.payments,
      }
    })),
  })
}
