// ============================================================
// Negret's · POST /api/criar-pix
// Gera o QR Code do PIX pra ativar a licença
// Igual ao PoolApp - só muda o external_reference pra negrets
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

  // Preços do Negret's - muda aqui se quiser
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
    const r = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': 'negrets-' + did + '-' + Date.now()
      },
      body: JSON.stringify({
        transaction_amount: valor,
        payment_method_id: 'pix',
        external_reference: 'negrets-' + did + '-' + plano.replace(/\s/g, ''),
        description: 'Negret\'s - Ativacao ' + plano,
        payer: { email: 'cliente@negrets.com' }
      })
    });
    const j = await r.json();

    if (!j || !j.id) {
      return end(res, 500, { error: 'Falha ao criar PIX', detail: j });
    }

    const qr = j.point_of_interaction && j.point_of_interaction.transaction_data;
    return end(res, 200, {
      ok: true,
      payment_id: j.id,
      valor,
      plano,
      qr_code: qr && qr.qr_code,
      qr_code_base64: qr && qr.qr_code_base64,
      ticket_url: qr && qr.ticket_url
    });
  } catch (e) {
    return end(res, 500, { error: 'Falha ao criar PIX', detail: String((e && e.message) || e) });
  }
};
