import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { storeState } from '@/lib/lic'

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
    stores: filtered.map((s) => {
      const st = storeState(s)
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
    }),
  })
}

/** ATIVAR / DESATIVAR direto, sem chave */
export async function POST(req: Request) {
  const g = await guard()
  if (g) return g
  const body = (await req.json().catch(() => ({}))) as { storeId?: string, days?: number | null, action?: 'activate' | 'deactivate' }

  const storeId = (body.storeId || '').trim()
  if (!storeId) return Response.json({ error: 'storeId obrigatório' }, { status: 400 })

  const store = await db.store.findUnique({ where: { id: storeId } })
  if (!store) return Response.json({ error: 'Loja não encontrada' }, { status: 404 })

  if (body.action === 'deactivate') {
    await db.store.update({
      where: { id: storeId },
      data: { status: 'blocked', licensedUntil: null } as any
    })
    return Response.json({ ok: true })
  }

  const days = body.days == null ? null : Math.max(1, Math.min(3650, Number(body.days)))
  const expires = days == null ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000)

  await db.store.update({
    where: { id: storeId },
    data: {
      status: 'active',
      licensedUntil: expires,
      trialEnd: expires,
      planNote: days == null ? 'Vitalício - ativado direto no painel' : `${days} dias - ativado direto no painel`,
    } as any
  })
  return Response.json({ ok: true, expires: expires ? expires.toISOString() : null })
}
