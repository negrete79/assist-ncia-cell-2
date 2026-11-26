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

/** ATIVAR / DESATIVAR / TRANSFERIR direto, sem chave */
export async function POST(req: Request) {
  const g = await guard()
  if (g) return g
  const body = (await req.json().catch(() => ({}))) as {
    storeId?: string
    fromId?: string
    toId?: string
    days?: number | null
    action?: 'activate' | 'deactivate' | 'transfer'
  }

  // ===== TRANSFERIR LICENÇA - resolve duplicata do reset =====
  if (body.action === 'transfer') {
    const fromId = (body.fromId || '').trim()
    const toId = (body.toId || body.storeId || '').trim()
    if (!fromId || !toId) return Response.json({ error: 'fromId e toId obrigatórios' }, { status: 400 })
    if (fromId === toId) return Response.json({ error: 'Origem e destino são iguais' }, { status: 400 })

    const [from, to] = await Promise.all([
      db.store.findUnique({ where: { id: fromId } }),
      db.store.findUnique({ where: { id: toId } }),
    ])
    if (!from) return Response.json({ error: 'Loja de origem não encontrada' }, { status: 404 })
    if (!to) return Response.json({ error: 'Loja de destino não encontrada' }, { status: 404 })

    const fromUntil = from.licensedUntil ?? from.trialEnd ?? null
    const toUntil = to.licensedUntil ?? to.trialEnd ?? null
    const bestUntil = fromUntil && toUntil
      ? (fromUntil.getTime() > toUntil.getTime() ? fromUntil : toUntil)
      : (fromUntil ?? toUntil)

    const bestPlanNote = from.planNote || to.planNote || null
    const bestLicenseKey = from.licenseKey || to.licenseKey || null

    await db.store.update({
      where: { id: toId },
      data: {
        status: from.status === 'blocked' ? 'blocked' : 'active',
        licensedUntil: bestUntil,
        trialEnd: bestUntil,
        planNote: bestPlanNote ? `${bestPlanNote} · transferida de ${from.name || from.deviceId.slice(0, 8)}` : 'Transferida do cadastro antigo',
        licenseKey: bestLicenseKey,
        name: to.name || from.name,
        whatsapp: to.whatsapp || from.whatsapp,
        cnpj: to.cnpj || from.cnpj,
      } as any,
    })

    try {
      await (db as any).payment.updateMany({
        where: { storeId: fromId },
        data: { storeId: toId },
      })
    } catch {}

    await db.store.delete({ where: { id: fromId } })

    try {
      await (db as any).event.create({
        data: {
          type: 'edicao',
          detail: `Licença transferida: ${from.name || from.deviceId} → ${to.name || to.deviceId}. Cadastro antigo apagado.`,
          storeId: toId,
        },
      })
    } catch {}

    return Response.json({
      ok: true,
      transferred: true,
      toId,
      fromId,
      licensedUntil: bestUntil ? bestUntil.toISOString() : null,
    })
  }

  // ===== ATIVAR / DESATIVAR (como antes) =====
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
