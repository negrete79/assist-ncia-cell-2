/* Pix de VENDAS da loja (caixa/OS/bancada) — o dinheiro é do LOJISTA.
   Contrato:
   POST /api/pix  { valor, descricao?, token?, payer_email? }
     → { id, status, qr_code, qr_code_base64 }  (QR dinâmico Mercado Pago)
   GET  /api/pix?id=...&token=...
     → { id, status, status_detail }

   Token aceito APENAS nesta ordem:
   1. enviado pelo app (token PRÓPRIO da loja, salvo no aparelho via
      Configurações → Pix Automático);
   2. header Authorization: Bearer ...;
   NUNCA usa o token do licenciador (mensalidade, fica em /api/lic/pay)
   nem o MP_ACCESS_TOKEN do servidor — senão as vendas caem na conta
   de quem revende o app. Sem token próprio, o app gera o QR estático
   com a chave Pix do próprio lojista. */
import { NextRequest, NextResponse } from 'next/server'
import { getMp } from '@/lib/lic'

const MP_PAYMENTS = 'https://api.mercadopago.com/v1/payments'

function resolveToken(bodyToken: string | undefined, req: NextRequest): string {
  const auth = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || ''
  return String(bodyToken || auth || '').trim()
}

/* O token do LICENCIADOR (mensalidade, fica em /api/lic/pay) e o do
   ambiente NUNCA podem receber venda de loja. Se chegarem aqui, é porque
   o aparelho da loja está com o token errado salvo (ex.: o revendedor
   configurou o DELE no celular do cliente, ou o app antigo caiu no
   fallback do servidor). Rejeita: o app cai no QR estático com a chave
   Pix do próprio lojista — mesmo rodando o app.html antigo. */
async function isLicenciadorToken(token: string): Promise<boolean> {
  if (!token) return false
  const lic = await getMp()
  if (lic.token && token === lic.token) return true
  const envTok = String(process.env.MP_ACCESS_TOKEN || '').trim()
  return !!envTok && token === envTok
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    valor?: number; descricao?: string; token?: string; payer_email?: string; external_reference?: string
  }
  const token = resolveToken(body.token, req)
  if (!token) {
    return NextResponse.json({ error: 'Sem token do Mercado Pago. Salve o SEU token em Configurações → Pix Automático, ou use a chave Pix (QR estático).' }, { status: 400 })
  }
  if (await isLicenciadorToken(token)) {
    return NextResponse.json(
      { error: 'Este é o token do LICENCIADOR do sistema — ele não pode receber vendas da loja. Salve o token do próprio lojista em Configurações → Pix Automático, ou use a chave Pix da loja (QR estático).' },
      { status: 403 }
    )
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
  if (await isLicenciadorToken(token)) {
    return NextResponse.json({ error: 'Token do licenciador não pode consultar venda de loja' }, { status: 403 })
  }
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
