import { db } from '@/lib/db'
import { guard, verifyAdminPass } from '@/lib/admin-auth'
import { grantActivation, logEvent, planLabelFor } from '@/lib/lic'

export const dynamic = 'force-dynamic'

const VALID_DAYS = [30, 60, 90, 365] as const

/** Ações sobre uma loja: ativar (manual), editar, bloquear, desbloquear. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g) return g

  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as {
    action?: string
    days?: number | null
    note?: string
    name?: string
    whatsapp?: string
    cnpj?: string
    deviceId?: string
    status?: string
  }

  const store = await db.store.findUnique({ where: { id } })
  if (!store) return Response.json({ error: 'Loja não encontrada.' }, { status: 404 })

  switch (body.action) {
    case 'activate': {
      let days: number | null = null
      if (body.days != null) {
        if (!VALID_DAYS.includes(body.days as (typeof VALID_DAYS)[number])) {
          return Response.json({ error: 'Duração inválida (30, 60, 90, 365 ou vitalício).' }, { status: 400 })
        }
        days = body.days
      }
      const label = planLabelFor(days, 'manual')
      const updated = await grantActivation(store.id, days, 'manual', label + (body.note ? ` — ${body.note.slice(0, 120)}` : ''))
      return Response.json({ ok: true, store: { id: updated.id, status: updated.status, licensedUntil: updated.licensedUntil } })
    }

    case 'edit': {
      const data: {
        name?: string | null
        whatsapp?: string | null
        cnpj?: string | null
        deviceId?: string
        status?: string
      } = {}
      if (body.name !== undefined) data.name = (body.name || '').trim().slice(0, 80) || null
      if (body.whatsapp !== undefined) data.whatsapp = (body.whatsapp || '').replace(/\D/g, '').slice(0, 15) || null
      if (body.cnpj !== undefined) data.cnpj = (body.cnpj || '').replace(/\D/g, '').slice(0, 14) || null
      if (body.deviceId !== undefined) {
        const nd = (body.deviceId || '').trim()
        if (!/^[A-Za-z0-9_-]{8,64}$/.test(nd)) {
          return Response.json({ error: 'Device ID inválido.' }, { status: 400 })
        }
        const dup = await db.store.findUnique({ where: { deviceId: nd } })
        if (dup && dup.id !== store.id) {
          return Response.json({ error: 'Esse Device ID já pertence a outra loja.' }, { status: 409 })
        }
        data.deviceId = nd
      }
      if (body.status !== undefined) {
        if (!['trial', 'active', 'blocked'].includes(body.status)) {
          return Response.json({ error: 'Status inválido.' }, { status: 400 })
        }
        data.status = body.status
      }
      const updated = await db.store.update({ where: { id: store.id }, data })
      await logEvent(store.id, 'edicao', `Dados editados: ${Object.keys(data).join(', ')}`)
      return Response.json({ ok: true, store: { id: updated.id, deviceId: updated.deviceId } })
    }

    case 'block': {
      await db.store.update({ where: { id: store.id }, data: { status: 'blocked' } })
      await logEvent(store.id, 'bloqueio', 'Loja bloqueada pelo admin')
      return Response.json({ ok: true })
    }

    case 'unblock': {
      // volta ao estado anterior: quem tinha licença volta a 'active' (vencida ou não,
      // o estado efetivo é calculado por computeState); quem nunca ativou volta a 'trial'
      const status = store.licensedUntil != null || store.licenseKey != null ? 'active' : 'trial'
      await db.store.update({ where: { id: store.id }, data: { status } })
      await logEvent(store.id, 'desbloqueio', 'Loja desbloqueada pelo admin')
      return Response.json({ ok: true })
    }

    default:
      return Response.json({ error: 'Ação desconhecida.' }, { status: 400 })
  }
}

/** Excluir loja — exige a senha do admin (segurança). */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard()
  if (g) return g

  const { id } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { adminPass?: string }
  const ok = await verifyAdminPass(body.adminPass || '')
  if (!ok) return Response.json({ error: 'Senha do admin incorreta — exclusão cancelada.' }, { status: 403 })

  const store = await db.store.findUnique({ where: { id } })
  if (!store) return Response.json({ error: 'Loja não encontrada.' }, { status: 404 })
  await db.store.delete({ where: { id } })
  await logEvent(null, 'exclusao', `Loja "${store.name || store.deviceId}" excluída (deviceId ${store.deviceId})`)
  return Response.json({ ok: true })
}
