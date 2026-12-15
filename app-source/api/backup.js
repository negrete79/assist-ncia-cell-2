// NEGRET'S — backup do banco da loja na nuvem (tabela BackupLoja).
// GET  /api/backup?did=X            → lista os backups da loja (mais recentes primeiro)
// GET  /api/backup?did=X&id=Y       → devolve o backup Y
// POST /api/backup {acao:'salvar', did, titulo, dados}                 → cria um backup
// POST /api/backup {acao:'restaurar', did, id, atual}                  → salva o estado atual como "ESTORNO" e devolve o backup pedido
const { PrismaClient } = require('@prisma/client');
const LIMITE = 50;
let prisma;
const db = () => prisma || (prisma = new PrismaClient());

async function salvar(did, titulo, dados) {
  const tam = Buffer.byteLength(dados, 'utf8');
  const r = await db().backupLoja.create({ data: { did, titulo: String(titulo || 'Backup').slice(0, 120), dados, tamanho: tam } });
  const antigos = await db().backupLoja.findMany({ where: { did }, orderBy: { criadoEm: 'desc' }, skip: LIMITE, select: { id: true } });
  if (antigos.length) await db().backupLoja.deleteMany({ where: { id: { in: antigos.map(a => a.id) } } });
  return r;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  const did = String(q.did || '').trim();
  if (!did || did.length > 64) return res.status(400).json({ ok: false, erro: 'DID da loja ausente' });
  try {
    if (req.method === 'GET') {
      if (q.id) {
        const b = await db().backupLoja.findFirst({ where: { id: String(q.id), did } });
        if (!b) return res.status(404).json({ ok: false, erro: 'Backup não encontrado' });
        return res.status(200).json({ ok: true, id: b.id, titulo: b.titulo, criadoEm: b.criadoEm, dados: b.dados });
      }
      const lista = await db().backupLoja.findMany({ where: { did }, orderBy: { criadoEm: 'desc' }, take: LIMITE, select: { id: true, titulo: true, criadoEm: true, tamanho: true } });
      return res.status(200).json({ ok: true, backups: lista });
    }
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      if (b.acao === 'salvar') {
        if (!b.dados || typeof b.dados !== 'string') return res.status(400).json({ ok: false, erro: 'dados ausentes' });
        if (Buffer.byteLength(b.dados, 'utf8') > 7 * 1024 * 1024) return res.status(413).json({ ok: false, erro: 'Backup maior que 7 MB — remova fotos antigas' });
        const r = await salvar(did, b.titulo, b.dados);
        return res.status(200).json({ ok: true, id: r.id, titulo: r.titulo, criadoEm: r.criadoEm, tamanho: r.tamanho });
      }
      if (b.acao === 'restaurar') {
        const alvo = await db().backupLoja.findFirst({ where: { id: String(b.id || ''), did } });
        if (!alvo) return res.status(404).json({ ok: false, erro: 'Backup não encontrado' });
        if (b.atual && typeof b.atual === 'string') await salvar(did, 'ESTORNO de ' + alvo.titulo, b.atual); // restauração por estorno
        return res.status(200).json({ ok: true, id: alvo.id, titulo: alvo.titulo, criadoEm: alvo.criadoEm, dados: alvo.dados });
      }
      return res.status(400).json({ ok: false, erro: 'acao inválida (salvar | restaurar)' });
    }
    return res.status(405).json({ ok: false, erro: 'método não suportado' });
  } catch (e) {
    console.error('backup', e.message);
    return res.status(503).json({ ok: false, erro: 'Serviço de backup indisponível (DATABASE_URL / prisma db push)' });
  }
};
