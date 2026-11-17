// ============================================================
// Negret's · GET /api/verificar-loja?did=LOJA123
// O app pergunta: "essa loja pode usar?"
// ============================================================
const { getStore } = require('./_store');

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

  const did = String((req.query && req.query.did) || '');
  if (!did) return end(res, 400, { ok: false, error: 'Falta ?did=' });

  try {
    const store = await getStore();
    const lojas = store.lojas || [];
    const loja = lojas.find(l => l.did === did || l.id === did);

    if (!loja) {
      return end(res, 200, { ok: true, found: false, did, status: 'not_found', ativo: false });
    }

    const agora = Date.now();
    let ativo = loja.status === 'active';

    // Se tem vencimento e já passou, considera expirado
    if (loja.licensedUntil) {
      const venc = new Date(loja.licensedUntil).getTime();
      if (venc <= agora) ativo = false;
    }

    let diasRestantes = null;
    if (loja.licensedUntil) {
      diasRestantes = Math.ceil((new Date(loja.licensedUntil).getTime() - agora) / (86400 * 1000));
      if (diasRestantes < 0) diasRestantes = 0;
    }

    return end(res, 200, {
      ok: true,
      found: true,
      did: loja.did,
      nome: loja.nome || '',
      status: ativo ? 'active' : 'expired',
      ativo,
      plano: loja.plano || 'TRIAL',
      licensedUntil: loja.licensedUntil || null,
      diasRestantes,
      ultimaAtivacao: loja.ultimaAtivacao || null
    });
  } catch (e) {
    return end(res, 500, { ok: false, error: 'Falha ao verificar loja', detail: String((e && e.message) || e) });
  }
};
