// ============================================================
// Negret's · GET /api/admin-config
// Lista todas as lojas pro painel
// É o que o admin.html lê pra mostrar a tabela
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

  const store = await getStore();
  const lojas = (store.lojas || []).map(l => {
    const vence = l.licensedUntil ? new Date(l.licensedUntil).getTime() : null;
    const restam = vence ? Math.max(0, Math.ceil((vence - Date.now()) / DAY_MS)) : (l.plano === 'VITALICIO' ? null : 0);
    const vencida = l.status === 'active' && vence && vence < Date.now();
    return {
      id: l.id,
      did: l.did,
      nome: l.nome,
      whatsapp: l.whatsapp,
      status: vencida ? 'expired' : l.status,
      plano: l.plano,
      dias: l.dias,
      licensedUntil: l.licensedUntil,
      restam,
      createdAt: l.createdAt,
      ultimaAtivacao: l.ultimaAtivacao || null,
      pagamentos: l.pagamentos || []
    };
  });

  // Mais recentes primeiro
  lojas.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  return end(res, 200, { ok: true, total: lojas.length, lojas });
};
