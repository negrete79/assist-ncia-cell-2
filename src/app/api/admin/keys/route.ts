import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { genLicenseKey, logEvent } from '@/lib/lic'

export const dynamic = 'force-dynamic'

const VALID_DAYS = [30, 60, 90, 365] as const

/** Chaves de ativação avulsas — listar e gerar. */
export async function GET() {
  const g = await guard()
  if (g) return g

  const keys = await db.licenseKey.findMany({ orderBy: { createdAt: 'desc' }, take: 300 })
  const usedIds = Array.from(
    new Set(keys.map((k) => k.usedByStoreId).filter((v): v is string => !!v)),
  )
  const stores = usedIds.length
    ? await db.store.findMany({
        where: { id: { in: usedIds } },
        select: { id: true, name: true, whatsapp: true },
      })
    : []
  const nameById = new Map(stores.map((s) => [s.id, s.name || s.whatsapp || 'Loja']))

  return Response.json({
    keys: keys.map((k) => ({
      id: k.id,
      key: k.key,
      days: k.days,
      note: k.note,
      usedBy: k.usedByStoreId ? nameById.get(k.usedByStoreId) || 'Loja' : null,
      usedAt: k.usedAt ? k.usedAt.toISOString() : null,
      createdAt: k.createdAt.toISOString(),
    })),
  })
}

export async function POST(req: Request) {
  const g = await guard()
  if (g) return g

  const body = (await req.json().catch(() => ({}))) as { days?: number | null; qty?: number; note?: string }
  let days: number | null = null
  if (body.days != null) {
    if (!VALID_DAYS.includes(body.days as (typeof VALID_DAYS)[number])) {
      return Response.json({ error: 'Duração inválida (30, 60, 90, 365 ou vitalício).' }, { status: 400 })
    }
    days = body.days
  }
  const qty = Math.min(100, Math.max(1, parseInt(String(body.qty), 10) || 1))
  const note = (body.note || '').trim().slice(0, 120) || null

  const created: string[] = []
  for (let i = 0; i < qty; i++) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const key = genLicenseKey()
      try {
        await db.licenseKey.create({ data: { key, days, note } })
        created.push(key)
        break
      } catch {
        /* colisão de chave — tenta de novo */
      }
    }
  }
  await logEvent(null, 'chave', `${created.length} chave(s) gerada(s) (${days == null ? 'vitalício' : days + ' dias'})`)
  return Response.json({ ok: true, keys: created })
}

/** Excluir chave - qualquer uma, usada ou não */
export async function DELETE(req: Request) {
  const g = await guard()
  if (g) return g
  const body = (await req.json().catch(() => ({}))) as { id?: string, all?: boolean }
  if (body.all) {
    await db.licenseKey.deleteMany({})
    await logEvent(null, 'chave', 'Histórico de chaves limpo no painel')
    return Response.json({ ok: true })
  }
  const id = (body.id || '').trim()
  if (!id) return Response.json({ error: 'id obrigatório' }, { status: 400 })
  const key = await db.licenseKey.findUnique({ where: { id } })
  if (!key) return Response.json({ error: 'Chave não encontrada' }, { status: 404 })
  await db.licenseKey.delete({ where: { id } })
  await logEvent(null, 'chave', `Chave ${key.key} excluída no painel`)
  return Response.json({ ok: true })
}
