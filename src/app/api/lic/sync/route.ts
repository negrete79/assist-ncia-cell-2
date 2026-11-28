import { resolveStore, storeStateHealed, getCommerce, logEvent, resolveOwnerByBackup, type StoreRow } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Sincronização do aparelho com a licenciadora (chamada pelo lic-gate.js).
    v1.9.9.10: se o aparelho manda cod+PIN do backup pareado, recebe a licença
    da LOJA (aparelho dono do backup) — 1 ativação cobre todos os aparelhos. */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      did?: string
      name?: string
      zap?: string
      cnpj?: string
      cod?: string
      pin?: string
    }
    const did = (body.did || '').trim()
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(did)) {
      return Response.json({ error: 'did inválido' }, { status: 400 })
    }
    const cod = (body.cod || '').trim()
    const pin = (body.pin || '').trim()
    let store: StoreRow | null = null
    let shared = false
    if (cod && pin) {
      const owner = await resolveOwnerByBackup(cod, pin)
      if (owner) {
        store = owner
        shared = true
      }
    }
    if (!store) {
      store = await resolveStore({
        did,
        name: body.name,
        whatsapp: body.zap,
        cnpj: body.cnpj,
      })
    }
    const state = await storeStateHealed(store)
    const commerce = await getCommerce()
    return Response.json({
      state,
      store: {
        name: store.name,
        status: store.status,
        trialEnd: store.trialEnd.toISOString(),
        licensedUntil: store.licensedUntil ? store.licensedUntil.toISOString() : null,
        planNote: store.planNote,
      },
      commerce,
      shared,
    })
  } catch (e) {
    await logEvent(null, 'erro', `sync: ${e instanceof Error ? e.message : 'falha'}`)
    return Response.json({ error: 'Falha interna' }, { status: 500 })
  }
}
