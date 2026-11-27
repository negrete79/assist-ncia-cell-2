/* Mock do /api/backup para testar o modo bancada SEM tocar no banco de produção.
   Mesmo contrato da rota real (src/app/api/backup/route.ts):
   POST {act:'save'|'load'|'check', cod, pin, data?} → {ok,ts,tam,data?} | {error}
   Serve o app.html em /app.html. Uso: node scripts/mock-sync-server.js [porta]  */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = +process.argv[2] || 3999;
const APP = path.resolve(__dirname, '..', 'download', 'reconciliado', 'app.html');
const STORE_FILE = '/tmp/mock-backup-store.json'; /* compartilhado entre as 2 portas (2 "aparelhos") */
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const storeGet = () => { try { return JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')); } catch { return {}; } };
const storeSet = (cod, row) => { const s = storeGet(); s[cod] = row; fs.writeFileSync(STORE_FILE, JSON.stringify(s)); };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), '[mock:' + PORT + ']', ...a);

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url, 'http://x' + req.url);
  if (req.method === 'GET' && (url.pathname === '/app.html' || url.pathname === '/')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(APP));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/lic-gate.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(fs.readFileSync(path.resolve(__dirname, '..', 'download', 'reconciliado', 'lic-gate.js')));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/backup') {
    let raw = '';
    for await (const c of req) raw += c;
    let body;
    try { body = JSON.parse(raw); } catch { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'JSON quebrado'})); return; }
    const cod = (body.cod || '').trim().toUpperCase();
    const pin = (body.pin || '').trim();
    if (!/^[A-Z0-9._-]{4,24}$/.test(cod)) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'Código da loja inválido'})); return; }
    if (!/^[0-9]{4,8}$/.test(pin)) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'PIN inválido'})); return; }
    const row = storeGet()[cod];
    if (body.act === 'save') {
      const data = typeof body.data === 'string' ? body.data : '';
      if (!data || data.length > 6e6) { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'Backup vazio ou grande demais'})); return; }
      try { JSON.parse(data); } catch { res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'JSON quebrado'})); return; }
      const r = { pinHash: sha(pin), data, tam: data.length, ts: new Date().toISOString() };
      storeSet(cod, r);
      log('save', cod, Math.round(data.length / 1365) + 'KB');
      res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify({ ok: true, ts: r.ts, tam: r.tam }));
      return;
    }
    if ((body.act === 'load' || body.act === 'check')) {
      if (!row || row.pinHash !== sha(pin)) { res.writeHead(403, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'Código ou PIN não conferem com nenhum backup.'})); return; }
      log(body.act, cod);
      const out = { ok: true, ts: row.ts, tam: row.tam };
      if (body.act === 'load') out.data = row.data;
      res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(out));
      return;
    }
    res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'Ação inválida.'}));
    return;
  }
  /* v1.9.9.10: lic/sync com a MESMA lógica da rota real — cod+PIN válido
     devolve a licença da LOJA (dono do backup, via config._licDid) */
  if (req.method === 'POST' && url.pathname === '/api/lic/sync') {
    let raw = '';
    for await (const c of req) raw += c;
    let body = {};
    try { body = JSON.parse(raw); } catch {}
    const cod = (body.cod || '').trim().toUpperCase();
    const pin = (body.pin || '').trim();
    let owner = null;
    if (cod && pin) {
      const row = storeGet()[cod];
      if (row && row.pinHash === sha(pin)) {
        try { owner = (JSON.parse(row.data).config || {})._licDid || null; } catch {}
      }
    }
    if (owner) {
      log('lic/sync PAREADO → licença da loja (dono ' + owner.slice(0, 6) + '…)');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        state: { mode: 'licensed', daysLeft: 365, untilIso: new Date(Date.now() + 365 * 864e5).toISOString(), planNote: 'Manual — 1 ano' },
        store: { name: 'Loja (dono)', status: 'active', trialEnd: new Date().toISOString(), licensedUntil: new Date(Date.now() + 365 * 864e5).toISOString(), planNote: 'Manual — 1 ano' },
        commerce: { price: 147, trialDays: 30, mpMode: 'demo', suporteZap: '5531982517147' },
        shared: true,
      }));
      return;
    }
    log('lic/sync próprio (sem pareamento válido) → trial');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      state: { mode: 'trial', daysLeft: 30, untilIso: new Date(Date.now() + 30 * 864e5).toISOString(), planNote: null, name: null, licenseKey: null },
      store: { name: null, status: 'trial', trialEnd: new Date(Date.now() + 30 * 864e5).toISOString(), licensedUntil: null, planNote: null },
      commerce: { price: 147, trialDays: 30, mpMode: 'demo', suporteZap: '5531982517147' },
      shared: false,
    }));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/lic/pubinfo') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ price: 147, trialDays: 30, mpMode: 'demo', suporteZap: '5531982517147', banners: [] }));
    return;
  }
  res.writeHead(404); res.end('nf');
});

server.listen(PORT, () => log('mock /api/backup em :' + PORT, '— app em http://localhost:' + PORT + '/app.html'));
