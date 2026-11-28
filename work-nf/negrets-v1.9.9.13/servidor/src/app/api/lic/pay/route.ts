import { db } from '@/lib/db'
import {
  resolveStore,
  computeState,
  createPixForStore,
  refreshPayment,
  storeStateHealed,
  resolveOwnerByBackup,
  logEvent,
  type StorePayment,
  type StoreRow,
} from '@/lib/lic'

export const dynamic = 'force-dynamic'

/** Gera o Pix (QR + copia e cola) para ativar/renovar a licença do aparelho.
    v1.9.9.10: com cod+PIN do backup pareado, o Pix é gerado para a LOJA
    (aparelho dono do backup) — pagar na bancada ativa todos os aparelhos. */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { did?: string; cod?: string; pin?: string }
    const did = (body.did || '').trim()
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(did)) {
      return Response.json({ error: 'did inválido' }, { status: 400 })
    }
    const cod = (body.cod || '').trim()
    const pin = (body.pin || '').trim()
    let store: StoreRow | null = null
    if (cod && pin) {
      const owner = await resolveOwnerByBackup(cod, pin)
      if (owner) store = owner
    }
    if (!store) store = await resolveStore({ did })
    const state = computeState(store)
    if (state.mode === 'licensed') {
      return Response.json({ error: 'Licença já ativa.' }, { status: 409 })
    }
    if (state.reason === 'blocked') {
      return Response.json({ error: 'Acesso suspenso — fale com o suporte.' }, { status: 403 })
    }
    const pay = await createPixForStore(store)
    if (!pay) return Response.json({ error: 'Falha ao criar cobrança' }, { status: 500 })
    return Response.json({
      payId: pay.id,
      amount: pay.amount,
      qrBase64: pay.qrBase64,
      copiaCola: pay.copiaCola,
      demo: pay.origin === 'demo',
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Falha ao gerar Pix'
    await logEvent(null, 'erro', `pay create: ${msg}`)
    return Response.json({ error: `Não foi possível gerar o Pix agora (${msg}).` }, { status: 502 })
  }
}

/** Consulta o status de um pagamento — com reconsulta ao MP como reforço do webhook. */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const id = url.searchParams.get('id') || ''
    const did = (url.searchParams.get('did') || '').trim()
    if (!id) return Response.json({ error: 'id obrigatório' }, { status: 400 })
    const pay = (await db.payment.findUnique({ where: { id }, include: { store: true } })) as
      | (StorePayment & { store: { deviceId: string } })
      | null
    if (!pay) return Response.json({ error: 'Cobrança não encontrada' }, { status: 404 })
    /* v1.9.9.10: o Pix pode ter sido gerado para a LOJA (aparelho dono do
       backup) a partir da bancada — aceita também cod+PIN do backup pareado. */
    let autorizado = !!(did && pay.store.deviceId === did)
    if (!autorizado) {
      const cod = (url.searchParams.get('cod') || '').trim()
      const pin = (url.searchParams.get('pin') || '').trim()
      if (cod && pin) {
        const owner = await resolveOwnerByBackup(cod, pin)
        autorizado = !!(owner && owner.id === pay.storeId)
      }
    }
    if (!autorizado) return Response.json({ error: 'Cobrança não encontrada' }, { status: 404 })
    const current = await refreshPayment(pay)
    const store = await db.store.findUnique({ where: { id: pay.storeId } })
    const state = store ? await storeStateHealed(store) : null
    return Response.json({
      status: current.status,
      demo: current.origin === 'demo',
      state,
    })
  } catch {
    return Response.json({ error: 'Falha ao consultar' }, { status: 500 })
  }
}
