/* NEGRETS — Pix dinâmico via Mercado Pago (função serverless da Vercel)
   ---------------------------------------------------------------------
   POST /api/pix   { valor, descricao?, token?, payer_email? }
     → cria uma cobrança Pix no Mercado Pago e devolve o QR dinâmico
   GET  /api/pix?id=123456&token=...
     → consulta o status do pagamento (pending | approved | ...)

   De onde vem o token (nesta ordem):
   1. enviado pelo próprio sistema (salvo em Mais → Configurações → Pix
      Automático, fica no localStorage e vai junto na requisição);
   2. header Authorization: Bearer ...;
   3. variável de ambiente MP_ACCESS_TOKEN configurada na Vercel
      (recomendado: Settings → Environment Variables → Redeploy).

   Coloque este arquivo na raiz do repositório, dentro da pasta "api/".
   A Vercel detecta a pasta "api/" automaticamente em projetos estáticos. */

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    const body = (req.method === 'POST' && req.body && typeof req.body === 'object') ? req.body : {}
    const q = req.query || {}
    const authHeader = req.headers.authorization ? String(req.headers.authorization).replace(/^Bearer\s+/i, '') : ''
    const token = String(body.token || q.token || authHeader || process.env.MP_ACCESS_TOKEN || '').trim()

    if (!token) {
      return res.status(400).json({ error: 'Sem token do Mercado Pago. Salve o token nas Configurações do sistema ou configure MP_ACCESS_TOKEN na Vercel.' })
    }

    /* ---------- POST: criar cobrança Pix ---------- */
    if (req.method === 'POST') {
      const valor = Number(body.valor)
      if (!valor || valor <= 0) return res.status(400).json({ error: 'Valor inválido' })

      const idem = (globalThis.crypto && globalThis.crypto.randomUUID)
        ? globalThis.crypto.randomUUID()
        : 'negrets-' + Date.now() + '-' + Math.random().toString(16).slice(2)

      const r = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idem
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
        const det = (d.cause && d.cause[0] && (d.cause[0].description || d.cause[0].code)) || ''
        return res.status(r.status).json({ error: (d.message || 'Falha no Mercado Pago') + (det ? ' — ' + det : '') })
      }
      const td = (d.point_of_interaction && d.point_of_interaction.transaction_data) || {}
      return res.status(200).json({
        id: d.id,
        status: d.status,
        qr_code: td.qr_code || d.qr_code || '',
        qr_code_base64: td.qr_code_base64 || d.qr_code_base64 || ''
      })
    }

    /* ---------- GET: consultar status ---------- */
    if (req.method === 'GET') {
      const id = String(q.id || '')
      if (!id) return res.status(400).json({ error: 'id ausente' })
      const r = await fetch('https://api.mercadopago.com/v1/payments/' + encodeURIComponent(id), {
        headers: { 'Authorization': 'Bearer ' + token }
      })
      const d = await r.json()
      if (!r.ok) return res.status(r.status).json({ error: d.message || 'Falha ao consultar pagamento' })
      return res.status(200).json({ id: d.id, status: d.status, status_detail: d.status_detail || '' })
    }

    return res.status(405).json({ error: 'Método não permitido' })
  } catch (e) {
    return res.status(500).json({ error: (e && e.message) || 'Erro inesperado' })
  }
}
