// ============================================================
// Negret's · POST /api/admin-login
// Entra no painel. Senha vem da Vercel: ADMIN_PASSWORD
// Se não tiver configurada, usa a senha padrão só pra testar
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
  const senha = String(body.senha || body.password || '').trim();
  const usuario = String(body.usuario || body.user || 'admin').trim();

  const SENHA_CERTA = process.env.ADMIN_PASSWORD || 'admin123';
  const USUARIO_CERTO = process.env.ADMIN_USER || 'admin';

  if (senha === SENHA_CERTA && usuario === USUARIO_CERTO) {
    // Token simples - o painel guarda no localStorage
    const token = Buffer.from(usuario + ':' + Date.now()).toString('base64');
    return end(res, 200, { ok: true, token, usuario });
  }

  return end(res, 401, { ok: false, error: 'Usuário ou senha incorretos' });
};
