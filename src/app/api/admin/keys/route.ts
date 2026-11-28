import { db } from '@/lib/db'
import { guard } from '@/lib/admin-auth'
import { genLicenseKey, planLabelFor, logEvent } from '@/lib/lic'

export const dynamic = 'force-dynamic'

type KeyRow = {
  id: string
  key: string
  days: number | null
  note: string | null
  usedByStoreId: string | null
  usedAt: Date | null
  createdAt: Date
}

/** Lista as chaves com o nome da loja que usou (v1.9.8.12). */
async function listKeys(): Promise<unknown> {
  const keys = await db.licenseKey.findMany({ orderBy: { createdAt: 'desc' }, take: 200 })
  const ids = Array.from(new Set(keys.map((k) => k.usedByStoreId).filter(Boolean))) as string[]
  const stores = ids.length ? await db.store.findMany({ where: { id: { in: ids } } }) : []
  const nameOf = new Map(stores.map((s) => [s.id, s.name || s.deviceId]))
  return {
    keys: keys.map((k: KeyRow) => ({
      id: k.id,
      key: k.key,
      days: k.days,
      note: k.note,
      usedByStoreId: k.usedByStoreId,
      usedAt: k.usedAt ? k.usedAt.toISOString() : null,
      usedByName: k.usedByStoreId ? nameOf.get(k.usedByStoreId) || null : null,
      label: planLabelFor(k.days, 'key'),
      createdAt: k.createdAt.toISOString(),
    })),
  }
}

/** Chaves de ativação manual: geradas aqui, digitadas no app pelo lojista. */
export async function GET() {
  const g = await guard()
  if (g) return g
  return Response.json(await listKeys())
}

export async function POST(req: Request) {
  const g = await guard()
  if (g) return g
  const body = (await req.json().catch(() => ({}))) as {
    days?: number | null
    note?: string
    qty?: number
  }
  const qty = Math.min(20, Math.max(1, parseInt(String(body.qty ?? 1), 10) || 1))
  const days =
    body.days == null ? null : Math.max(1, Math.min(3650, parseInt(String(body.days), 10) || 0))
  const note = (body.note || '').trim().slice(0, 120) || null
  for (let i = 0; i < qty; i++) {
    /* colisão de chave é improvável — tenta de novo em caso de duplicidade */
    for (let t = 0; t < 5; t++) {
      try {
        await db.licenseKey.create({ data: { key: genLicenseKey(), days, note } })
        break
      } catch {
        if (t === 4) throw new Error('Não foi possível gerar uma chave única — tente de novo.')
      }
    }
  }
  return Response.json(await listKeys())
}

/** Excluir chave NÃO usada (v1.9.8.12d). Usadas ficam como histórico. */
export async function DELETE(req: Request) {
  const g = await guard()
  if (g) return g
  const body = (await req.json().catch(() => ({}))) as { id?: string }
  const id = (body.id || '').trim()
  if (!id) return Response.json({ error: 'id obrigatório' }, { status: 400 })
  const key = await db.licenseKey.findUnique({ where: { id } })
  if (!key) return Response.json({ error: 'Chave não encontrada' }, { status: 404 })
  if (key.usedByStoreId) {
    return Response.json(
      { error: 'Esta chave já foi usada — ela vira histórico e não pode ser excluída.' },
      { status: 400 },
    )
  }
  await db.licenseKey.delete({ where: { id } })
  await logEvent(null, 'chave', `Chave ${key.key} excluída no painel (não usada)`)
  return Response.json(await listKeys())
}
