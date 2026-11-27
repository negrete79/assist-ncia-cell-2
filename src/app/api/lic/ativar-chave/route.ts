import { redeemActivationKey, storeStateHealed, resolveOwnerByBackup, logEvent } from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Ativação manual por chave: o lojista digita a chave recebida do suporte
    (v1.9.8.12). Mesma forma de resposta do /api/lic/sync — o gate aplica o
    estado na hora. v1.9.9.10: com cod+PIN do backup pareado, a chave ativa a
    LOJA (aparelho dono do backup) — ativar na bancada libera todos. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    did?: string
    chave?: string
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
  try {
    const cod = (body.cod || '').trim()
    const pin = (body.pin || '').trim()
    const owner = cod && pin ? await resolveOwnerByBackup(cod, pin) : null
    const alvoDid = owner ? owner.deviceId : did
    const store = await redeemActivationKey(alvoDid, String(body.chave || ''), {
      name: body.name,
      whatsapp: body.zap,
      cnpj: body.cnpj,
    })
    const state = await storeStateHealed(store)
    return Response.json({
      state,
      store: {
        name: store.name,
        status: store.status,
        trialEnd: store.trialEnd.toISOString(),
        licensedUntil: store.licensedUntil ? store.licensedUntil.toISOString() : null,
        planNote: store.planNote,
      },
    })
  } catch (e) {
    const m = e instanceof Error ? e.message : 'Falha ao ativar'
    await logEvent(null, 'erro', `ativar-chave: ${m}`)
    return Response.json({ error: m }, { status: 400 })
  }
}
