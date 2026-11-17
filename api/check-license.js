// ============================================================
// Negret's · GET /api/check-license
// Igual ao PoolApp, adaptado:
//   ?did=XXX         → devolve a licença da loja (é o que o selo lê)
//   ?payment_id=123   → consulta o pagamento Pix no Mercado Pago
//   ?code=NEG-XXXX   → valida código de ativação manual
// ============================================================
const { getStore } = require('./_store');
const DAY_MS = 86400 * 1000;

function end(res, code, obj) {
  res.writeHead(code, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json'
  });
  res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return end(res, 204, {});
  if (req.method !== 'GET') return end(res, 405, { error: 'Use GET' });

  const url = new URL(req.url, 'http://x');
  const did = (url.searchParams.get('did') || '').trim();
  const pid = url.searchParams.get('payment_id');
  const code = (url.searchParams.get('code') || '').trim().toUpperCase();

  // ---- 1) Licença da loja pelo DID - É ISSO QUE O SELO LÊ ----
  if (did && !pid && !code) {
    const store = await getStore();
    const loja = (store.lojas || []).find(l => l.did === did || l.id === did);
    if (!loja) return end(res, 200, { found: false, status: 'trial', plano: 'TRIAL', dias: 30 });

    const vence = loja.licensedUntil ? new Date(loja.licensedUntil).getTime() : 0;
    const restam = vence ? Math.max(0, Math.ceil((vence - Date.now()) / DAY_MS)) : 0;
    const vencida = loja.status === 'active' && vence && vence < Date.now();

    return end(res, 200, {
      found: true,
      status: vencida ? 'expired' : loja.status, // trial | active | expired
      plano: loja.plano, // TRIAL | 30 DIAS | 60 DIAS | 90 DIAS | 1 ANO | VITALICIO
      dias: loja.dias,
      licensedUntil: loja.licensedUntil,
      restam,
      nome: loja.nome,
      whatsapp: loja.whatsapp
    });
  }

  // ---- 2) Consulta de pagamento Pix - igual ao PoolApp ----
  if (pid) {
    const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
    if (!token) return end(res, 500, { error: 'MERCADOPAGO_ACCESS_TOKEN não configurado' });
    try {
      const r = await fetch('https://api.mercadopago.com/v1/payments/' + encodeURIComponent(pid), {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      const j = await r.json();
      const approved = j && j.status === 'approved';
      const nosso = j && typeof j.external_reference === 'string' && j.external_reference.indexOf('negrets') === 0;
      if (approved && nosso) return end(res, 200, { paid: true, status: j.status, amount: j.transaction_amount });
      return end(res, 200, { paid: false, status: (j && j.status) || 'unknown' });
    } catch (e) {
      return end(res, 500, { error: 'Falha ao consultar Mercado Pago', detail: String((e && e.message) || e) });
    }
  }

  // ---- 3) Código de ativação manual - igual ao PoolApp, com NEG- ----
  if (code) {
    const list = (process.env.NEG_CODES || '')
      .split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    const valid = list.length ? list.includes(code) : /^NEG-[A-Z0-9]{4}$/.test(code);
    return end(res, 200, { valid, expires: Date.now() + 30 * DAY_MS });
  }

  return end(res, 400, { error: 'Informe did, payment_id ou code' });
};
