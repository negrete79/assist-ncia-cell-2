// ============================================================
// Negret's · POST /api/create-payment
// Cria link de pagamento (checkout) - pra você mandar no WhatsApp
// ============================================================

function end(res, code, obj) {
  res.writeHead(code, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json'
  });
  res.end(JSON.stringify(obj));
}

function parseBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => {
      try { resolve(JSON.parse(b || '{}')); }
      catch { resolve({}); }
    });
  });
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return end(res, 204, {});
  if (req.method !== 'POST') return end(res, 405, { error: 'Use POST' });

  const body = await parseBody(req);
  const did = String(body.did || '').trim();
  const plano = String(body.plano || '30 DIAS').toUpperCase().trim();

  const PRECOS = {
    '30 DIAS': 29.90,
    '60 DIAS': 49.90,
    '90 DIAS': 69.90,
    '1 ANO': 199.90,
    'VITALICIO': 299.90,
    'VITALÍCIO': 299.90
  };
  const valor = PRECOS[plano] || 29.90;

  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) return end(res, 500, { error: 'MERCADOPAGO_ACCESS_TOKEN não configurado' });
  if (!did) return end(res, 400, { error: 'Informe did' });

  try {
    const r = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        external_reference: 'negrets-' + did + '-' + plano.replace(/\s/g, ''),
        items: [{
          title: 'Negret\'s - Ativacao ' + plano,
          quantity: 1,
          unit_price: valor,
          currency_id: 'BRL'
        }],
        back_urls: {
          success: 'https://negrets.vercel.app/pago.html',
          failure: 'https://negrets.vercel.app/pago.html',
          pending: 'https://negrets.vercel.app/pago.html'
        },
        auto_return: 'approved'
      })
    });
    const j = await r.json();

    if (!j || !j.id) {
      return end(res, 500, { error: 'Falha ao criar link', detail: j });
    }

    return end(res, 200, {
      ok: true,
      preference_id: j.id,
      init_point: j.init_point,
      sandbox_init_point: j.sandbox_init_point,
      valor,
      plano
    });
  } catch (e) {
    return end(res, 500, { error: 'Falha ao criar link', detail: String((e && e.message) || e) });
  }
};
