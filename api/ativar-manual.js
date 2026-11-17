// ============================================================
// Negret's · POST /api/ativar-manual
// Você clica no painel: 30 / 60 / 90 / 1 ANO / VITALICIO
// Ele grava no _store.js e o selo do app lê no check-license
// ============================================================
const { getStore, saveStore, novaLoja } = require('./_store');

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

// 30 -> 30 dias, 60 -> 60, 90 -> 90, 365 -> 1 ANO, null -> VITALICIO
function planoParaDias(plano) {
  const p = String(plano || '').toUpperCase().trim();
  if (p === 'VITALICIO' || p === 'VITALÍCIO' || p === 'VITALICIA') return null;
  if (p === '1 ANO' || p === '365' || p === '365 DIAS') return 365;
  if (p === '90' || p === '90 DIAS') return 90;
  if (p === '60' || p === '60 DIAS') return 60;
  if (p === '30' || p === '30 DIAS') return 30;
  const n = parseInt(p, 10);
  if (!isNaN(n) && n > 0) return n;
  return 30;
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return end(res, 204, {});
  if (req.method !== 'POST') return end(res, 405, { error: 'Use POST' });

  const body = await parseBody(req);
  const did = String(body.did || body.id || '').trim();
  const nome = String(body.nome || '').trim();
  const whatsapp = String(body.whatsapp || '').trim();
  if (!did) return end(res, 400, { error: 'Informe did' });

  const dias = planoParaDias(body.plano || body.dias);
  const store = await getStore();
  store.lojas = store.lojas || [];

  let loja = store.lojas.find(l => l.did === did || l.id === did);
  if (!loja) {
    loja = novaLoja(did, nome, whatsapp);
    store.lojas.push(loja);
  }
  if (nome) loja.nome =
