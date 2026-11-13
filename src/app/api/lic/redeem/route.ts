import { db } from '@/lib/db'
import { resolveStore, grantActivation, computeState, logEvent } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Resgata uma chave de ativação avulsa (NEG-XXXX-XXXX-XXXX). */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { did?: string; key?: string }
    const did = (body.did || '').trim()
    const keyRaw = (body.key || '').trim().toUpperCase()
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(did)) {
      return Response.json({ error: 'did inválido' }, { status: 400 })
    }
    if (!/^NEG-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(keyRaw)) {
      return Response.json({ error: 'Chave inválida — use o formato NEG-XXXX-XXXX-XXXX.' }, { status: 400 })
    }
    const key = await db.licenseKey.findUnique({ where: { key: keyRaw } })
    if (!key) return Response.json({ error: 'Chave não encontrada.' }, { status: 404 })
    if (key.usedByStoreId && key.usedAt) {
      return Response.json({ error: 'Esta chave já foi utilizada.' }, { status: 409 })
    }
    const store = await resolveStore({ did })
    const state = computeState(store)
    if (state.mode === 'licensed') {
      return Response.json({ error: 'Licença já ativa — guarde a chave para uma renovação futura.' }, { status: 409 })
    }
    if (state.reason === 'blocked') {
      return Response.json({ error: 'Acesso suspenso — fale com o suporte.' }, { status: 403 })
    }
    const label = key.days == null ? 'Vitalício (chave)' : `Ativação por chave — ${key.days === 365 ? '1 ano' : key.days + ' dias'}`
    await grantActivation(store.id, key.days ?? null, 'key', label)
    await db.licenseKey.update({
      where: { id: key.id },
      data: { usedByStoreId: store.id, usedAt: new Date() },
    })
    await logEvent(store.id, 'chave', `Chave ${keyRaw} resgatada`)
    const refreshed = await db.store.findUnique({ where: { id: store.id } })
    return Response.json({ ok: true, state: computeState(refreshed!) })
  } catch {
    return Response.json({ error: 'Falha ao resgatar chave' }, { status: 500 })
  }
}
