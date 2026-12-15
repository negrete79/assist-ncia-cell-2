// NEGRET'S — cobrança Pix dinâmica do Mercado Pago (GET) + webhook de aprovação que ativa/renewa a licença (POST).
// Variáveis de ambiente: MERCADO_PAGO_ACCESS_TOKEN (obrigatória p/ Pix real), MP_WEBHOOK_SECRET (opcional), PUBLIC_URL (p/ notification_url),
// PAGADOR_EMAIL, PLANOS_JSON (ex.: {"30":39.9,"vitalicio":890}) para alterar preços sem mexer no código.
// Sem token o endpoint responde em modo de teste (mock) — nunca em produção.
const crypto = require('crypto');
const lic = require('./lic');

const PLANOS_PADRAO = { '30': { dias: 30, valor: 39.9 }, '60': { dias: 60, valor: 69.9 }, '90': { dias: 90, valor: 99.9 }, mensal: { dias: 30, valor: 34.9 }, '365': { dias: 365, valor: 349 }, vitalicio: { dias: 36500, valor: 890 } };
function planos() {
  const p = Object.entries(PLANOS_PADRAO).map(([k, v]) => [k, { ...v }]);
  try { const j = JSON.parse(process.env.PLANOS_JSON || '{}'); for (const [k, v] of Object.entries(j)) { const i = p.findIndex(([kk]) => kk === k); if (i >= 0) p[i][1].valor = Number(v); } } catch (e) {}
  return Object.fromEntries(p);
}
const MP = 'https://api.mercadopago.com';
const token = () => process.env.MERCADO_PAGO_ACCESS_TOKEN || '';

async function criarCobranca(did, plano, host) {
  const P = planos()[plano];
  if (!P) throw Object.assign(new Error('Plano inválido'), { status: 400 });
  if (!token()) {
    // modo de teste: sem token não há cobrança real; o webhook de teste (?mock=1) pode simular a aprovação
    return { ok: true, mock: true, id: 'MOCK-' + Date.now().toString(36), valor: P.valor, plano, dias: P.dias, copia_cola: 'NEGRETS-TESTE-' + did.slice(-8).toUpperCase() + '-' + plano.toUpperCase(), qr_base64: null };
  }
  const r = await fetch(MP + '/v1/payments', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transaction_amount: P.valor, description: "NEGRET'S — plano " + plano, payment_method_id: 'pix',
      payer: { email: process.env.PAGADOR_EMAIL || (did.slice(-12) + '@negrets.app') },
      external_reference: did + '|' + plano, metadata: { did, plano },
      notification_url: (process.env.PUBLIC_URL || ('https://' + host)) + '/api/pix'
    })
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error((j && j.message) || 'Mercado Pago HTTP ' + r.status), { status: 502 });
  const tx = (j.point_of_interaction && j.point_of_interaction.transaction_data) || {};
  return { ok: true, mock: false, id: String(j.id), valor: P.valor, plano, dias: P.dias, copia_cola: tx.qr_code || '', qr_base64: tx.qr_code_base64 || null, ticket_url: tx.ticket_url || '' };
}

function assinaturaOk(req, paymentId) {
  const sec = process.env.MP_WEBHOOK_SECRET;
  if (!sec) return true; // sem segredo configurado não há o que verificar
  const sig = String(req.headers['x-signature'] || '');
  const ts = (sig.match(/ts=(\d+)/) || [])[1], v1 = (sig.match(/v1=([0-9a-f]+)/) || [])[1], rid = req.headers['x-request-id'] || '';
  if (!ts || !/^[0-9a-f]{64}$/.test(v1 || '')) return false;
  const esperado = crypto.createHmac('sha256', sec).update('' + paymentId + ';' + rid + ';' + ts).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(v1));
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const did = String((req.query || {}).did || '').trim(), plano = String((req.query || {}).plano || '30');
      if (!did) return res.status(400).json({ ok: false, erro: 'DID ausente' });
      const c = await criarCobranca(did, plano, req.headers.host);
      return res.status(200).json(c);
    }
    if (req.method === 'POST') {
      const q = req.query || {}, b = req.body || {};
      const paymentId = String((q['data.id'] || q.id) || (b.data && b.data.id) || b.id || '').replace(/\D/g, '');
      if (!paymentId) return res.status(400).json({ ok: false, erro: 'webhook sem id de pagamento' });
      if (!assinaturaOk(req, paymentId)) return res.status(401).json({ ok: false, erro: 'assinatura inválida' });
      if (q.mock && !token()) {
        // simulação local de aprovação: /api/pix?mock=1&did=...&plano=...
        const did = String(q.did || ''), plano = String(q.plano || '30');
        const P = planos()[plano];
        if (!did || !P) return res.status(400).json({ ok: false, erro: 'did/plano ausentes' });
        const p = await lic.ativar(did, plano, P.dias, paymentId);
        return res.status(200).json({ ok: true, ativo: true, expira: p.expira.getTime(), licCode: p.licCode });
      }
      const r = await fetch(MP + '/v1/payments/' + paymentId, { headers: { Authorization: 'Bearer ' + token() } });
      const j = await r.json();
      if (!r.ok) return res.status(502).json({ ok: false, erro: 'Mercado Pago HTTP ' + r.status });
      if (j.status === 'approved') {
        const [did, plano] = String(j.external_reference || '').split('|');
        const P = planos()[plano];
        if (did && P) {
          const p = await lic.ativar(did, plano, P.dias, j.id);
          return res.status(200).json({ ok: true, ativo: true, expira: p.expira.getTime(), licCode: p.licCode });
        }
        return res.status(202).json({ ok: true, observacao: 'pagamento sem DID/plano — nada a ativar' });
      }
      return res.status(200).json({ ok: true, status: j.status });
    }
    return res.status(405).json({ ok: false, erro: 'método não suportado' });
  } catch (e) {
    return res.status(e.status || 500).json({ ok: false, erro: e.message });
  }
};
