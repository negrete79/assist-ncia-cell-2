// ============================================================
// Negret's · POST /api/ativar-por-pagamento
// Backup do webhook: app pergunta "esse pagamento já foi pago?"
// Se foi, ativa na hora
// ============================================================
const { getStore, saveStore } = require('./_store');
const DAY_MS = 86400 * 1000;

function end(res, code, obj) {
  res.writeHead(code, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json'
  });
  res.end(JSON.stringify(obj));
}

function planoDeRef(ref) {
  const r = String(ref || '').toUpperCase();
  if (r.includes('VITALICIO') || r.includes('VITALÍCIO')) return { plano: 'VITALICIO', dias: null };
  if (r.includes('1ANO') || r.includes('1 ANO') || r.includes('365')) return { plano: '1 ANO', dias: 365 };
  if (r.includes('90')) return { plano: '90 DIAS', dias: 90 };
  if (r.includes('60')) return { plano: '60 DIAS', dias: 60 };
  return { plano: '30 DIAS', dias: 30 };
}

function didDeRef(ref) {
  const m = String(ref || '').match(/^negrets-(.+?)-(?:30DIAS|60DIAS|90DIAS|1ANO|VITALICIO|VITALÍCIO)$/i);
  if (m) return m[1];
  let s = String(ref || '').replace(/^negrets-/i, '');
  s = s.replace(/-(30DIAS|60DIAS|90DIAS|1ANO|VITALICIO|VITALÍCIO)$/i, '');
  return s;
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return end(res, 204, {});
  if (req.method === 'GET') return end(res, 200, { ok: true, msg: 'ativar-por-pagamento online' });
  if (req.method !== 'POST') return end(res, 405, { error: 'Use POST' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  if (!body || typeof body !== 'object') body = {};

  const paymentId = String(body.payment_id || body.paymentId || body.id || '');
  if (!paymentId) return end(res, 400, { error: 'Falta payment_id' });

  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) return end(res, 500, { error: 'MERCADOPAGO_ACCESS_TOKEN não configurado' });

  try {
    const r = await fetch('https://api.mercadopago.com/v1/payments/' + encodeURIComponent(paymentId), {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const pay = await r.json();

    if (!pay || pay.id == null) {
      return end(res, 404, { ok: false, error: 'Pagamento não encontrado', detail: pay });
    }

    if (pay.status !== 'approved') {
      return end(res, 200, { ok: false, status: pay.status, msg: 'Ainda não aprovado, tente de novo em alguns segundos' });
    }

    const ref = String(pay.external_reference || '');
    const did = didDeRef(ref) || String(body.did || '');
    if (!did) return end(res, 200, { ok: false, msg: 'Sem did na referencia' });

    const { plano, dias } = planoDeRef(ref);
    const store = await getStore();
    store.lojas = store.lojas || [];

    let loja = store.lojas.find(l => l.did === did || l.id === did);
    if (!loja) {
      loja = {
        id: did, did, nome: '', whatsapp: '',
        status: 'active', plano: 'TRIAL', dias: 0,
        licensedUntil: null, createdAt: new Date().toISOString(),
        pagamentos: []
      };
      store.lojas.push(loja);
    }

    // Não ativa 2x o mesmo pagamento
    const jaAtivou = (loja.pagamentos || []).some(p => String(p.payment_id) === paymentId);
    if (jaAtivou) {
      return end(res, 200, { ok: true, jaAtivado: true, did, plano: loja.plano, licensedUntil: loja.licensedUntil });
    }

    const agora = Date.now();
    const vencAtual = loja.licensedUntil ? new Date(loja.licensedUntil).getTime() : 0;
    const base = (loja.status === 'active' && vencAtual > agora) ? vencAtual : agora;

    if (dias === null) {
      loja.status = 'active'; loja.plano = 'VITALICIO'; loja.dias = null; loja.licensedUntil = null;
    } else {
      loja.status = 'active'; loja.plano = plano; loja.dias = dias;
      loja.licensedUntil = new Date(base + dias * DAY_MS).toISOString();
    }

    loja.ultimaAtivacao = new Date().toISOString();
    loja.pagamentos = loja.pagamentos || [];
    loja.pagamentos.push({ tipo: 'pix', plano: loja.plano, dias: loja.dias, payment_id: paymentId, em: loja.ultimaAtivacao, valor: pay.transaction_amount });

    await saveStore(store);
    return end(res, 200, { ok: true, did, plano: loja.plano, licensedUntil: loja.licensedUntil });
  } catch (e) {
    return end(res, 500, { error: 'Falha ao verificar pagamento', detail: String((e && e.message) || e) });
  }
};
