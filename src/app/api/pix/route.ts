/* Pix dinâmico do próprio sistema NEGRET'S (a loja cobra seus clientes).
   Contrato:
   POST /api/pix  { valor, descricao?, token?, payer_email? }
     → { id, status, qr_code, qr_code_base64 }  (QR dinâmico Mercado Pago)
   GET  /api/pix?id=...&token=...
     → { id, status, status_detail }

   Token resolvido nesta ordem:
   1. enviado pelo app (salvo no localStorage via Configurações → Pix Automático);
   2. header Authorization: Bearer ...;
   3. variável de ambiente MP_ACCESS_TOKEN.
   (O token do licenciador — usado em /api/lic/pay — fica separado no banco.) */
import { NextRequest, NextResponse } from 'next/server'

const MP_PAYMENTS = 'https://api.mercadopago.com/v1/payments'

function resolveToken(bodyToken: string | undefined, req: NextRequest): string {
  const auth = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || ''
  return String(bodyToken || auth || process.env.MP_ACCESS_TOKEN || '').trim()
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    valor?: number; descricao?: string; token?: string; payer_email?: string; external_reference?: string
  }
  const token = resolveToken(body.token, req)
  if (!token) {
    return NextResponse.json({ error: 'Sem token do Mercado Pago. Salve o token nas Configurações do sistema ou defina MP_ACCESS_TOKEN.' }, { status: 400 })
  }
  const valor = Number(body.valor)
  if (!valor || valor <= 0 || !isFinite(valor)) {
    return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
  }
  try {
    const r = await fetch(MP_PAYMENTS, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': crypto.randomUUID()
      },
      body: JSON.stringify({
        transaction_amount: Math.round(valor * 100) / 100,
        description: String(body.descricao || 'NEGRETS - Venda').slice(0, 120),
        payment_method_id: 'pix',
        external_reference: String(body.external_reference || 'NEGRETS').slice(0, 64),
        payer: { email: String(body.payer_email || 'cliente@negrets.app') }
      })
    })
    const d = await r.json()
    if (!r.ok) {
      const c = Array.isArray(d.cause) && d.cause[0] ? String(d.cause[0].description || d.cause[0].code || '') : ''
      return NextResponse.json({ error: (d.message || 'Falha no Mercado Pago') + (c ? ' — ' + c : '') }, { status: r.status })
    }
    const td = d.point_of_interaction?.transaction_data || {}
    return NextResponse.json({
      id: d.id,
      status: d.status,
      qr_code: td.qr_code || d.qr_code || '',
      qr_code_base64: td.qr_code_base64 || d.qr_code_base64 || ''
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Erro inesperado' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || ''
  if (!id) return NextResponse.json({ error: 'id ausente' }, { status: 400 })
  const token = resolveToken(req.nextUrl.searchParams.get('token') || undefined, req)
  if (!token) return NextResponse.json({ error: 'Sem token do Mercado Pago' }, { status: 400 })
  try {
    const r = await fetch(MP_PAYMENTS + '/' + encodeURIComponent(id), {
      headers: { Authorization: 'Bearer ' + token }
    })
    const d = await r.json()
    if (!r.ok) return NextResponse.json({ error: d.message || 'Falha ao consultar pagamento' }, { status: r.status })
    return NextResponse.json({ id: d.id, status: d.status, status_detail: d.status_detail || '' })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Erro inesperado' }, { status: 500 })
  }
}
