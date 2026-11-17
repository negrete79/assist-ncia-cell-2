// ============================================================
// Negret's · GET /api/check-status?payment_id=123
// O app fica perguntando: "já pagou?"
// Se pagou, já devolve paid:true e o app ativa na hora
// ============================================================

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
  const pid = url.searchParams.get('payment_id') || url.searchParams.get('id');
  if (!pid) return end(res, 400, { error: 'Informe payment_id' });

  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) return end(res, 500, { error: 'MERCADOPAGO_ACCESS_TOKEN não configurado' });

  try {
    const r = await fetch('https://api.mercadopago.com/v1/payments/' + encodeURIComponent(pid), {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const j = await r.json();
    const paid = j && j.status === 'approved';
    return end(res, 200, {
      paid,
      status: (j && j.status) || 'unknown',
      amount: j && j.transaction_amount,
      external_reference: j && j.external_reference
    });
  } catch (e) {
    return end(res, 500, { error: 'Falha ao consultar Mercado Pago', detail: String((e && e.message) || e) });
  }
};
