// NEGRET'S — registro de licenças por aparelho (DID). Trial de 30 dias; renovação via /api/pix (webhook do Mercado Pago).
// O DID fica guardado no servidor: apagar o localStorage do aparelho NÃO renova o trial.
const { PrismaClient } = require('@prisma/client');
const TRIAL_DIAS = 30;
let prisma;
const db = () => prisma || (prisma = new PrismaClient());
const codigo = () => 'NG' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();

async function registrar(did, zap, loja) {
  return db().licenca.upsert({
    where: { did },
    create: { did, zap: zap || '', loja: loja || '', inicio: new Date(), expira: new Date(Date.now() + TRIAL_DIAS * 86400000), plano: 'trial', licCode: codigo() },
    update: { ...(zap ? { zap } : {}), ...(loja ? { loja } : {}) }
  });
}

// os pagamentos ficam como texto JSON (mesmo schema no SQLite e no Postgres)
const lePagamentos = v => { try { const j = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(j) ? j : []; } catch (e) { return []; } };

async function ativar(did, plano, dias, pagamentoId) {
  const novo = { pagamentoId: String(pagamentoId), plano, dias, em: new Date().toISOString() };
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const p = await db().licenca.findUnique({ where: { did } });
    if (!p) { // aparelho sem trial registrado (ex.: reinstalação): nasce já com o plano pago
      try { return await db().licenca.create({ data: { did, inicio: new Date(), expira: new Date(Date.now() + dias * 86400000), plano, licCode: codigo(), pagamentos: JSON.stringify([novo]) } }); }
      catch (e) { if (tentativa === 4) throw e; continue; } // dois avisos do mesmo pagamento chegaram juntos: relê o registro
    }
    const lista = lePagamentos(p.pagamentos);
    if (lista.some(x => String(x.pagamentoId) === novo.pagamentoId)) return p; // aviso repetido do mesmo pagamento não soma duas vezes
    lista.push(novo);
    const expira = new Date(Math.max(Date.now(), p.expira.getTime()) + dias * 86400000);
    // só grava se o vencimento continuar o que foi lido (dois avisos ao mesmo tempo não perdem um pagamento)
    const r = await db().licenca.updateMany({ where: { did, expira: p.expira }, data: { expira, plano, pagamentos: JSON.stringify(lista) } });
    if (r.count === 1) return { ...p, expira, plano, pagamentos: JSON.stringify(lista) };
  }
  throw new Error('licença em atualização — repita a solicitação');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {}, b = req.body || {};
  const did = String(q.did || b.did || '').trim();
  const zap = String(q.zap || b.zap || '').replace(/\D/g, '').slice(0, 20);
  const loja = String(q.loja || b.loja || '').slice(0, 80);
  if (!did || did.length < 8 || did.length > 64) return res.status(400).json({ ok: false, erro: 'DID inválido' });
  try {
    const p = await registrar(did, zap, loja);
    const trialAte = new Date(p.inicio.getTime() + TRIAL_DIAS * 86400000).getTime();
    return res.status(200).json({ ok: true, ativo: p.expira.getTime() > Date.now(), inicio: p.inicio.getTime(), expira: p.expira.getTime(), trialAte, plano: p.plano, licCode: p.licCode, agora: Date.now() });
  } catch (e) {
    console.error('lic', e.message);
    return res.status(503).json({ ok: false, erro: 'Banco de licenças indisponível (DATABASE_URL / prisma db push)' });
  }
};
module.exports.ativar = ativar;
module.exports.registrar = registrar;
