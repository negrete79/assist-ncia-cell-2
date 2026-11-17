// ============================================================
// Negret's · POST /api/admin-excluir
// Apaga a loja do painel
// ============================================================
const { getStore, saveStore } = require('./_store');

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
  const did = String(body.did || body.id || '').trim();
  if (!did) return end(res, 400, { ok: false, error: 'Informe did' });

  const store = await getStore();
  const antes = (store.lojas || []).length;
  store.lojas = (store.lojas || []).filter(l => l.did !== did && l.id !== did);

  if (store.lojas.length === antes) {
    return end(res, 404, { ok: false, error: 'Loja não encontrada' });
  }

  await saveStore(store);
  return end(res, 200, { ok: true, removido: did });
};
