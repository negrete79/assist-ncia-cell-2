/* ================================================================
   NEGRET'S — CAMADA DE LICENCIAMENTO v1.9.9.2
   Injetada no app original SEM alterar nenhuma lógica existente.
   - Trial de 30 dias por aparelho + WhatsApp (anti-reset no servidor)
   - Bloqueio total ao vencer, com Pix QR (Mercado Pago) na tela
   - Tolerância offline de 72h com o último estado válido
   - v1.8: ATIVAÇÃO MANUAL REMOVIDA — acabou a chave NEG-XXXX-XXXX-XXXX
     (tela do Pix) e o botão ATIVAR do painel. A licença agora vem
     EXCLUSIVAMENTE do Pix dinâmico aprovado pelo webhook do Mercado Pago.
   - v1.8.1: o selo de licença paga mostra SÓ "ATIVADO ✅" — sem plano,
     sem data de vencimento (detalhe continua só no painel)
   - v1.9: tela ACESSO SUSPENSO ganhou mensagem de reativação + botão
     WhatsApp do suporte (número configurável no painel) com a mensagem
     já preenchida: nome da loja + código de licença + DID do aparelho
   - v1.1: selo verde "SISTEMA ATIVO" (com a data de validade) e
     guia de instalação PWA quando o navegador não oferece o prompt
   - v1.2: selo dinâmico por plano (30/60/90/1 ano/vitalício/mensal)
     seguindo o painel; sync a cada 5 min; mudança de plano faz o
     selo voltar a aparecer mesmo depois de ocultado com o ×
   - v1.3: botão SAIR na tela do Pix (quando o teste ainda corre, volta
     ao sistema; no bloqueio, fecha a aba sem expor o app) e selo
     "SISTEMA ATIVO" também na página de rastreio do cliente
   - v1.4: selo "SISTEMA ATIVO" fica PERMANENTE na tela inicial (sem ×
     e sem ocultar por 24 h — só com licença ativa; teste gratuito
     continua com o banner). Botão SAIR da tela do Pix em tamanho cheio.
   - v1.5: o selo deixa de ser o flutuante do canto e passa a ser o
     componente dourado .seloLic desenhado pelo próprio app.html (no
     topo, ao lado de NEGRET'S, e dentro de Configurações). A cada sync
     o gate dispara o evento "negrets-lic" e o app repinta o selo.
   - v1.6: SEM bypass de dono/master — o selo espelha exatamente o painel
     (TRIAL incluído: 💎 TRIAL · X dias). O bloco manual antigo do HTML
     original ("SELO LICENÇA - DINÂMICO", texto fixo LICENÇA ATIVADA •
     VITALÍCIA que ignorava o painel) é removido do DOM automaticamente
     pelo scrubLegacySelo(), mesmo em app.html velho já publicado. No
     rastreio do cliente o selo só vai com licença paga (clientOk).
   - v1.7: o selo fica SÓ nas Configurações (saiu do topo do app), com o
     texto "<PLANO> ATIVADO · vence em <data> (restam X dias)" — 30/60/90
     dias/1 ano espelhando o plano escolhido no painel, e VITALÍCIA sem
     data de vencimento. Continua trocando sozinho a cada sync.
   - v1.9.9.2: CORREÇÃO DO "Vencimento: —"
     Painel mostrava 25/11/2027 mas o app mostrava — porque:
     1) o servidor às vezes manda o vencimento como licensedUntil /
        validUntil / expiresAt / vencimento, e não como untilIso;
     2) se o celular não tinha nada salvo, não havia fallback e o
        cache gravava o estado sem data pra sempre.
     Agora normalizeState mapeia TODOS os nomes possíveis, nunca
     grava cache de licença paga sem data se já houve data salva,
     e NEGRETS_LICENSE() sempre expõe untilIso + daysLeft pro
     PAINEL DO DIA / GERENCIAR PLANO lerem certo.
   ================================================================ */
(function () {
  'use strict';

  var LS_DID = 'negrets_did';
  var LS_LIC = 'negrets_lic_v1';
  var LS_PLANO = 'negrets_plano';
  var LS_VENC = 'negrets_vencimento';
  var LS_TIPO = 'negrets_tipo';
  var GRACE_MS = 72 * 3600 * 1000;
  var DID = null;

  var state = null;
  var commerce = { price: 147, trialDays: 30, mpMode: 'demo', suporteZap: '5531982517147' };
  var overlayEl = null, bannerEl = null, activeEl = null, pwaOvEl = null;
  var pwaEvt = null;
  var syncedOnce = false;
  var currentPayId = null, pollTimer = null, payPollTries = 0;
  var syncing = false;

  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function money(v) {
    return 'R$ ' + (+v || 0).toFixed(2).replace('.', ',');
  }
  function fmtDate(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('pt-BR');
    } catch (e) { return '—'; }
  }
  function brlDigits(s) { return String(s || '').replace(/\D/g, ''); }

  function didGet() {
    var d = null;
    try { d = localStorage.getItem(LS_DID); } catch (e) {}
    if (!d) {
      var m = document.cookie.match(/(?:^|;\s*)negrets_did=([^;]+)/);
      if (m) d = decodeURIComponent(m[1]);
    }
    if (!d || !/^[A-Za-z0-9_-]{8,64}$/.test(d)) {
      d = 'D' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    }
    didSet(d);
    return d;
  }
  function didSet(d) {
    try { localStorage.setItem(LS_DID, d); } catch (e) {}
    try {
      document.cookie = 'negrets_did=' + encodeURIComponent(d) + '; Max-Age=63072000; Path=/; SameSite=Lax';
    } catch (e) {}
  }

  function appCfg() {
    try {
      var db = JSON.parse(localStorage.getItem('negrets_v6') || '{}');
      var loja = (db.config && db.config.loja) || {};
      return {
        name: String(loja.nome || '').trim().slice(0, 80),
        zap: brlDigits(loja.zap).slice(0, 15),
        cnpj: brlDigits(loja.cnpj).slice(0, 14)
      };
    } catch (e) { return { name: '', zap: '', cnpj: '' }; }
  }

  function cacheRead() {
    try { return JSON.parse(localStorage.getItem(LS_LIC) || 'null'); } catch (e) { return null; }
  }
  function cacheWrite(st) {
    try {
      if (st && st.mode === 'trial' && !st.untilIso) return;
      // v1.9.9.2: nunca sobrescreve um cache COM data por um SEM data
      if (st && st.mode === 'licensed' && !st.untilIso && st.tipo !== 'vitalicio') {
        var old = cacheRead();
        if (old && old.state && old.state.untilIso) return;
      }
      localStorage.setItem(LS_LIC, JSON.stringify({ state: st, at: Date.now() }));
    } catch (e) {}
  }

  function savedRead() {
    try {
      var p = localStorage.getItem(LS_PLANO) || '';
      var v = localStorage.getItem(LS_VENC) || '';
      var t = localStorage.getItem(LS_TIPO) || '';
      if (!p && !v && !t) return null;
      return { plano: p, vencimento: v, tipo: t };
    } catch (e) { return null; }
  }
  function savedWrite(plano, venc, tipo) {
    try {
      if (plano) localStorage.setItem(LS_PLANO, String(plano)); else localStorage.removeItem(LS_PLANO);
      if (venc) localStorage.setItem(LS_VENC, String(venc)); else localStorage.removeItem(LS_VENC);
      if (tipo) localStorage.setItem(LS_TIPO, String(tipo)); else localStorage.removeItem(LS_TIPO);
    } catch (e) {}
  }
  function diasRestantesDe(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d)) return null;
      return Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86400000));
    } catch (e) { return null; }
  }
  function tipoFromDias(d) {
    if (d === 30) return 'chave_30_dias';
    if (d === 60) return 'chave_60_dias';
    if (d === 90) return 'chave_90_dias';
    if (d === 365) return 'chave_1_ano';
    return 'chave';
  }
  function pickUntilIso(st) {
    if (!st) return null;
    var cands = [st.untilIso, st.licensedUntil, st.validUntil, st.expiresAt, st.vencimento, st.validade, st.expires, st.until];
    for (var i = 0; i < cands.length; i++) {
      var v = cands[i];
      if (!v) continue;
      var d = new Date(v);
      if (!isNaN(d.getTime())) return d.toISOString();
      // aceita também "25/11/2027" ou "2027-11-25"
      if (typeof v === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(v)) {
        var p = v.split('/');
        var d2 = new Date(+p[2], +p[1] - 1, +p[0], 23, 59, 59);
        if (!isNaN(d2.getTime())) return d2.toISOString();
      }
    }
    return null;
  }

  function normalizeState(st) {
    if (!st) return st;
    // trial também precisa da data
    if (st.mode === 'trial') {
      var tu = pickUntilIso(st);
      if (tu) {
        st.untilIso = tu;
        var td = diasRestantesDe(tu);
        if (td != null) st.daysLeft = td;
      }
      return st;
    }
    if (st.mode !== 'licensed') return st;

    // v1.9.9.2: mapeia qualquer nome que o servidor mandar
    var mapped = pickUntilIso(st);
    if (mapped) st.untilIso = mapped;

    var saved = savedRead() || {};
    var note = String(st.planNote || st.plano || '');
    var low = note.toLowerCase();
    if (saved.tipo === 'vitalicio' || low.indexOf('vital') >= 0) {
      st.planNote = note || saved.plano || 'Plano vitalício';
      st.untilIso = null;
      st.daysLeft = null;
      st.tipo = 'vitalicio';
      savedWrite(st.planNote, '', 'vitalicio');
      return st;
    }
    // sem data na resposta? mantém a última data salva (não zera)
    if (!st.untilIso && saved.vencimento) {
      st.untilIso = saved.vencimento;
      if (!st.planNote) st.planNote = saved.plano || 'Plano ativo';
    }
    if (st.untilIso) {
      var dias = diasRestantesDe(st.untilIso);
      var tipo = saved.tipo || tipoFromDias(dias);
      var plano = st.planNote || saved.plano || 'Plano ativo';
      st.tipo = tipo;
      st.planNote = plano;
      savedWrite(plano, st.untilIso, tipo);
      if (dias != null) st.daysLeft = dias;
      // expõe também nos outros nomes pra qualquer tela ler
      st.licensedUntil = st.untilIso;
      st.validUntil = st.untilIso;
    } else if (!st.planNote) {
      st.planNote = 'Plano ativo';
    }
    return st;
  }

  function api(path, opts) {
    opts = opts || {};
    opts.cache = 'no-store';
    if (opts.body) {
      opts.method = opts.method || 'POST';
      opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    }
    return fetch(path, opts).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) { var err = new Error(j.error || ('HTTP ' + r.status)); err.payload = j; throw err; }
        return j;
      });
    });
  }

  function sync() {
    if (syncing) return Promise.resolve();
    syncing = true;
    return api('/api/lic/sync', {
      body: JSON.stringify(Object.assign({ did: DID }, appCfg()))
    }).then(function (j) {
      // o servidor pode mandar o estado dentro de j.state ou solto em j
      var raw = j.state || j;
      // e o vencimento pode vir no nível de cima (j.licensedUntil)
      if (raw && !raw.untilIso && j.licensedUntil) raw.untilIso = j.licensedUntil;
      if (raw && !raw.untilIso && j.validUntil) raw.untilIso = j.validUntil;
      state = normalizeState(raw);
      syncedOnce = true;
      if (j.commerce) commerce = j.commerce;
      cacheWrite(state);
      return j;
    }).finally(function () { syncing = false; });
  }

  function injectCss() {
    if ($('licGateCss')) return;
    var css = [
      '#licOverlay{position:fixed;inset:0;z-index:999999;background:#080808;display:none;',
      'align-items:flex-start;justify-content:center;overflow-y:auto;padding:28px 16px calc(28px + env(safe-area-inset-bottom,0px));}',
      '#licOverlay.on{display:flex}',
      '#licOverlay::before{content:"";position:fixed;inset:0;background:',
      'radial-gradient(60% 40% at 50% 0%,rgba(212,175,55,.09),transparent 70%);pointer-events:none}',
      '.lic-in{width:100%;max-width:420px;text-align:center;position:relative;animation:licIn .3s}',
      '@keyframes licIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
      '.lic-logo{filter:drop-shadow(0 0 16px rgba(212,175,55,.25));margin-bottom:14px}',
      '.lic-t{font-family:Cinzel,Georgia,serif;font-size:17px;letter-spacing:.18em;color:#d4af37;margin:0 0 8px}',
      '.lic-s{font-family:Jost,"Segoe UI",sans-serif;color:#8f897a;font-size:13.5px;line-height:1.6;margin:0 auto 4px;max-width:340px}',
      '.lic-price{font-family:Cinzel,Georgia,serif;color:#ece7dc;font-size:25px;font-weight:700;margin:12px 0 2px}',
      '.lic-price small{display:block;font-family:Jost,sans-serif;font-size:11px;letter-spacing:.2em;color:#8f897a;font-weight:400;margin-top:3px}',
      '.lic-card{background:#121212;border:1px solid #1e1e1e;border-radius:16px;padding:16px;margin-top:14px}',
      '.lic-qr{background:#fff;border-radius:14px;padding:12px;display:inline-block;margin-bottom:12px}',
      '.lic-qr img{display:block;width:218px;height:218px;image-rendering:pixelated}',
      '.lic-code{background:#0a0a0a;border:1px dashed #2c2718;border-radius:12px;padding:9px 11px;font-size:10.5px;',
      'word-break:break-all;color:#b6b0a0;line-height:1.45;max-height:92px;overflow-y:auto;font-family:monospace;text-align:left}',
      '.lic-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;',
      'background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;border-radius:13px;padding:13px 16px;',
      'font-weight:600;font-size:13.5px;letter-spacing:.1em;font-family:Jost,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}',
      '.lic-btn:active{transform:scale(.97)}',
      '.lic-btn.ghost{background:none;border:1px solid #2e2a1f;color:#d4af37}',
      '.lic-btn.sm{padding:10px 12px;font-size:12.5px}',
      '.lic-demo{display:inline-block;font-size:10px;letter-spacing:.14em;color:#e8a44c;border:1px solid rgba(232,164,76,.5);',
      'background:rgba(232,164,76,.08);border-radius:99px;padding:4px 10px;margin-bottom:10px}',
      '.lic-err{background:rgba(224,112,112,.1);border:1px solid rgba(224,112,112,.4);color:#ffb3b3;border-radius:12px;',
      'padding:9px 12px;font-size:12.5px;margin-top:10px;display:none;text-align:center}',
      '.lic-foot{color:#5d594e;font-size:10px;letter-spacing:.16em;margin-top:16px;font-family:Jost,sans-serif}',
      '.lic-spin{width:32px;height:32px;border:3px solid #26241d;border-top-color:#d4af37;border-radius:99px;',
      'animation:licSp 1s linear infinite;margin:26px auto}',
      '@keyframes licSp{to{transform:rotate(360deg)}}',
      '#licBanner{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(88px + env(safe-area-inset-bottom,0px));',
      'z-index:80;display:none;align-items:center;gap:10px;width:min(94vw,540px);background:#141208;',
      'border:1px solid rgba(212,175,55,.55);border-radius:14px;padding:9px 12px;color:#efe8cf;',
      'font-family:Jost,"Segoe UI",sans-serif;font-size:12.5px;box-shadow:0 8px 26px rgba(0,0,0,.55)}',
      '#licBanner.urgent{background:#1a0e08;border-color:rgba(232,164,76,.7)}',
      '#licBanner .lb{flex:1;line-height:1.35}#licBanner b{color:#d4af37}',
      '#licBanner button{flex:0 0 auto;background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;',
      'border-radius:10px;padding:8px 12px;font-weight:700;font-size:11.5px;letter-spacing:.08em;cursor:pointer;font-family:Jost,sans-serif}',
      '#licBanner .bx{flex:0 0 auto;background:none;border:0;color:#8f897a;font-size:17px;line-height:1;cursor:pointer;padding:2px 4px}',
      '#licActive{position:fixed;left:10px;bottom:calc(64px + env(safe-area-inset-bottom,0px));z-index:45;display:none;',
      'align-items:center;gap:7px;max-width:72vw;background:rgba(10,24,13,.92);border:1px solid rgba(110,200,130,.45);',
      'border-radius:99px;padding:6px 9px 6px 11px;color:#bfe8c8;font-family:Jost,"Segoe UI",sans-serif;font-size:11px;',
      'letter-spacing:.05em;box-shadow:0 6px 20px rgba(0,0,0,.45)}',
      '#licActive .ic{font-size:13px;line-height:1;flex:0 0 auto;filter:drop-shadow(0 0 5px rgba(0,0,0,.55))}',
      '#licActive .atxt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#licActive .ax{flex:0 0 auto;background:none;border:0;color:#7fae8a;font-size:14px;line-height:1;cursor:pointer;padding:2px 3px;font-family:inherit}',
      '#licPwaOv{position:fixed;inset:0;z-index:999998;background:rgba(0,0,0,.8);display:flex;align-items:center;',
      'justify-content:center;padding:22px 16px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}',
      '.lic-steps{display:flex;gap:6px;justify-content:center;margin-top:10px;flex-wrap:wrap}',
      '.lic-steps span{font-size:10px;color:#8f897a;border:1px solid #242218;border-radius:99px;padding:4px 9px;letter-spacing:.04em}'
    ].join('');
    var st = document.createElement('style');
    st.id = 'licGateCss';
    st.textContent = css;
    document.head.appendChild(st);
  }

  var LOGO = '<svg class="lic-logo" width="58" height="58" viewBox="0 0 72 72">' +
    '<path d="M36 4 68 36 36 68 4 36Z" fill="#080808" stroke="#d4af37" stroke-width="3"/>' +
    '<path d="M36 16 56 36 36 56 16 36Z" fill="none" stroke="#d4af37" stroke-width="1.4"/>' +
    '<text x="36" y="48" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#d4af37" text-anchor="middle">N</text></svg>';

  function lockOpen(opts) {
    opts = opts || {};
    if (!overlayEl) {
      overlayEl = h('div', { id: 'licOverlay' });
      document.body.appendChild(overlayEl);
    }
    document.body.style.overflow = 'hidden';
    overlayEl.classList.add('on');

    var inner = h('div', { class: 'lic-in' });
    var title, sub;
    if (state && state.reason === 'blocked') {
      title = 'ACESSO SUSPENSO';
      sub = 'Esta licença foi suspensa pelo administrador do sistema.<br>Seus dados continuam salvos neste aparelho.' +
        '<br>Para reativar, fale com o suporte NEGRET\u2019S pelo WhatsApp — a mensagem já sai com o nome da sua loja e o código da licença.';
    } else if (state && state.reason === 'license_over') {
      title = 'MENSALIDADE PENDENTE';
      sub = 'Sua licença venceu em <b style="color:#ece7dc">' + fmtDate(state.untilIso) + '</b>.' +
        '<br>Pague o Pix abaixo e o sistema libera na hora — seus dados estão todos salvos.';
    } else if (opts.offline) {
      title = 'SEM CONEXÃO';
      sub = 'Não foi possível verificar sua licença agora.<br>Reconecte à internet e toque em tentar de novo.';
    } else {
      title = 'SEU TESTE GRATUITO TERMINOU';
      sub = 'Assine para continuar usando o sistema completo: ordens, bancada, caixa, estoque, financeiro e rastreio do cliente.' +
        '<br>Seus dados continuam salvos neste aparelho.';
    }
    inner.innerHTML = LOGO +
      '<h1 class="lic-t">' + title + '</h1>' +
      '<p class="lic-s">' + sub + '</p>';
    overlayEl.innerHTML = '';
    overlayEl.appendChild(inner);

    var keyBox = h('div', { style: 'margin-top:16px;text-align:left;background:rgba(212,175,55,.04);border:1px solid #2e2a1f;border-radius:12px;padding:12px' });
    keyBox.appendChild(h('div', { class: 'lic-s', style: 'margin:0 0 8px;font-size:12px;color:#d4af37;letter-spacing:.08em' }, '🔑 TEM UMA CHAVE DE ATIVAÇÃO?'));
    var keyIn = h('input', {
      type: 'text', placeholder: 'NEG-XXXX-XXXX-XXXX', autocapitalize: 'characters', autocomplete: 'off',
      style: 'width:100%;box-sizing:border-box;background:#111;border:1px solid #2e2a1f;border-radius:10px;color:#ece7dc;padding:11px 12px;font-size:14px;letter-spacing:.06em;text-transform:uppercase;outline:none'
    });
    keyBox.appendChild(keyIn);
    var keyErr = h('div', { style: 'display:none;color:#e07070;font-size:12px;margin-top:7px;line-height:1.5' });
    var keyBtn = h('button', { class: 'lic-btn ghost sm', type: 'button', style: 'margin-top:9px' }, 'ATIVAR COM A CHAVE');
    keyBtn.onclick = function () {
      var v = String(keyIn.value || '').trim();
      if (!v) { keyErr.textContent = 'Digite a chave que o suporte te passou.'; keyErr.style.display = 'block'; return; }
      keyBtn.disabled = true; keyBtn.textContent = 'ATIVANDO…'; keyErr.style.display = 'none';
      window.NEGRETS_REDEEM(v).then(function () {
        keyIn.value = '';
      }).catch(function (e) {
        keyErr.textContent = (e && e.message) || 'Chave inválida.';
        keyErr.style.display = 'block';
        keyBtn.disabled = false; keyBtn.textContent = 'ATIVAR COM A CHAVE';
      });
    };
    keyBox.appendChild(keyBtn);
    keyBox.appendChild(keyErr);
    inner.appendChild(keyBox);

    if (state && state.reason === 'blocked') {
      var zapN = String(commerce.suporteZap || '5531982517147').replace(/\D/g, '') || '5531982517147';
      var waMsg = 'Olá! Quero reativar meu sistema NEGRET\u2019S.\n' +
        'Loja: ' + ((state && state.name) || '—') + '\n' +
        'Código de licença: ' + ((state && state.licenseKey) || '—') + '\n' +
        'Aparelho (DID): ' + DID;
      var waBtn = h('a', {
        class: 'lic-btn',
        href: 'https://wa.me/' + zapN + '?text=' + encodeURIComponent(waMsg),
        target: '_blank', rel: 'noopener', style: 'text-decoration:none',
      }, '💬 REATIVAR VIA WHATSAPP');
      inner.appendChild(waBtn);
      inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA"));
      return;
    }
    if (opts.offline) {
      var b0 = h('button', { class: 'lic-btn', type: 'button' }, 'TENTAR DE NOVO');
      b0.onclick = function () { location.reload(); };
      inner.appendChild(b0);
      return;
    }

    var priceBox = h('div', { class: 'lic-price' }, money(commerce.price) + '<small>POR MÊS · RENOVAÇÃO VIA PIX · CANCELE QUANDO QUISER</small>');
    inner.appendChild(priceBox);

    var card = h('div', { class: 'lic-card' });
    inner.appendChild(card);

    if (commerce.mpMode === 'demo') {
      card.appendChild(h('div', { class: 'lic-demo' }, 'MODO DEMONSTRAÇÃO — QR DE TESTE'));
    }
    var steps = h('div', { class: 'lic-steps' },
      '<span>1 · Escaneie ou copie o Pix</span><span>2 · Pague no app do banco</span><span>3 · Toque em VERIFICAR</span>');
    card.appendChild(steps);

    var err = h('div', { class: 'lic-err' });
    inner.appendChild(err);

    var qrZone = h('div');
    qrZone.innerHTML = '<div class="lic-spin"></div>';
    card.appendChild(qrZone);

    var btnVerify = null;
    btnVerify = h('button', { class: 'lic-btn', type: 'button', style: 'display:none' }, 'JÁ PAGUEI — VERIFICAR AGORA');
    btnVerify.onclick = function () { checkPay(true); };

    api('/api/lic/pay', { body: JSON.stringify({ did: DID }) }).then(function (j) {
      currentPayId = j.payId;
      payPollTries = 0;
      qrZone.innerHTML = '';
      var qr = h('div', { class: 'lic-qr' });
      var img = h('img', { alt: 'Pix QR Code' });
      img.src = 'data:image/png;base64,' + j.qrBase64;
      qr.appendChild(img);
      qrZone.appendChild(qr);
      if (j.demo) qrZone.appendChild(h('div', { class: 'lic-demo', style: 'margin:0 0 10px' }, 'PAGAMENTO SIMULADO (DEMONSTRAÇÃO)'));
      var code = h('div', { class: 'lic-code' }, (j.copiaCola || '').replace(/</g, '&lt;'));
      qrZone.appendChild(code);
      var btnCopy = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'COPIAR CÓDIGO PIX (COPIA E COLA)');
      btnCopy.onclick = function () {
        copyText(j.copiaCola || '').then(function () {
          btnCopy.textContent = 'CÓDIGO COPIADO ✔';
          setTimeout(function () { btnCopy.textContent = 'COPIAR CÓDIGO PIX (COPIA E COLA)'; }, 2200);
        });
      };
      qrZone.appendChild(btnCopy);
      btnVerify.style.display = '';
      card.appendChild(btnVerify);
      startPoll();
    }).catch(function (e) {
      qrZone.innerHTML = '<p class="lic-s">' + (e.message || 'Falha ao gerar o Pix.') + '</p>';
      var retry = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'GERAR NOVAMENTE');
      retry.onclick = function () { overlayEl.classList.remove('on'); overlayEl = null; lockOpen(); };
      qrZone.appendChild(retry);
    });

    var canLeave = !opts.offline && state && state.mode === 'trial';
    var btnExit = h('button', { class: 'lic-btn ghost', type: 'button' },
      canLeave ? 'SAIR — VOLTAR AO SISTEMA' : 'SAIR');
    btnExit.onclick = function () {
      if (canLeave) {
        overlayEl.classList.remove('on');
        document.body.style.overflow = '';
        overlayEl = null;
        return;
      }
      window.close();
      setTimeout(function () {
        if (!overlayEl) return;
        var bye = h('div', { class: 'lic-in' });
        bye.innerHTML = LOGO +
          '<h1 class="lic-t">VOCÊ JÁ PODE FECHAR ESTA ABA</h1>' +
          '<p class="lic-s">O sistema permanece bloqueado até o pagamento — seus dados ficam salvos neste aparelho.<br>Volte quando quiser para pagar.</p>';
        var back = h('button', { class: 'lic-btn ghost sm', type: 'button', style: 'margin-top:6px' }, 'VOLTAR PARA O PAGAMENTO');
        back.onclick = function () { lockOpen(); };
        bye.appendChild(back);
        bye.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA"));
        overlayEl.innerHTML = '';
        overlayEl.appendChild(bye);
      }, 400);
    };
    inner.appendChild(btnExit);
    inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA · SEUS DADOS FICAM SALVOS NESTE APARELHO"));
  }

  function showErr(m) {
    var e = document.querySelector('#licOverlay .lic-err');
    if (e) { e.textContent = m; e.style.display = 'block'; }
  }

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).catch(function () { return legacyCopy(t); });
    }
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }

  function startPoll() {
    stopPoll();
    pollTimer = setInterval(function () {
      payPollTries++;
      if (payPollTries > 40) { stopPoll(); return; }
      checkPay(false);
    }, 8000);
  }
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

  function checkPay(manual) {
    if (!currentPayId) return;
    api('/api/lic/pay?id=' + encodeURIComponent(currentPayId) + '&did=' + encodeURIComponent(DID))
      .then(function (j) {
        if (j.status === 'approved') { success(j.state); return; }
        if (manual) {
          if (j.status === 'pending') showErr('Ainda não identificamos o pagamento. O Pix costuma cair em segundos — aguarde um instante e toque de novo.');
          else showErr('Pagamento não aprovado (' + j.status + '). Gere um novo Pix se necessário.');
        }
      })
      .catch(function (e) { if (manual) showErr(e.message || 'Falha ao verificar.'); });
  }

  function success(st) {
    stopPoll();
    state = normalizeState(st || { mode: 'licensed' });
    cacheWrite(state);
    var inner = document.querySelector('#licOverlay .lic-in');
    if (inner) {
      inner.innerHTML = LOGO +
        '<h1 class="lic-t" style="color:#8fd48f">LICENÇA ATIVADA ✔</h1>' +
        '<p class="lic-s">Tudo pronto! O sistema vai abrir com todos os recursos liberados.</p>' +
        '<div class="lic-spin"></div>';
    }
    setTimeout(function () { location.reload(); }, 1600);
  }

  function bannerDismissed() {
    try { return localStorage.getItem('negrets_lic_banner') === '1'; } catch (e) { return false; }
  }
  function bannerDismiss() {
    try { localStorage.setItem('negrets_lic_banner', '1'); } catch (e) {}
    if (bannerEl) bannerEl.style.display = 'none';
  }
  function bannerShow(daysLeft) {
    if (!bannerEl) {
      bannerEl = h('div', { id: 'licBanner' });
      document.body.appendChild(bannerEl);
    }
    var urgent = daysLeft <= 5;
    bannerEl.className = urgent ? 'urgent' : '';
    var txt = daysLeft === 1
      ? 'Último dia do seu teste gratuito!'
      : 'Teste gratuito — restam <b>' + daysLeft + ' dias</b> com tudo liberado.';
    bannerEl.innerHTML =
      '<span class="lb">' + txt + '</span>' +
      '<button type="button" id="licBanAct">ATIVAR AGORA</button>' +
      '<button type="button" class="bx" id="licBanX" aria-label="Fechar e não mostrar mais">×</button>';
    document.body.appendChild(bannerEl);
    bannerEl.style.display = 'flex';
    var act = $('licBanAct');
    if (act) act.onclick = function () { lockOpen(); };
    var x = $('licBanX');
    if (x) x.onclick = bannerDismiss;
  }

  var PLAN_STYLES = {
    vital:   { key: 'vital',    icon: '👑', label: 'VITALÍCIA',     border: 'rgba(212,175,55,.8)',  bg: 'rgba(26,20,0,.94)',  color: '#ffd700' },
    ano:     { key: 'ano',      icon: '⬛', label: 'PLANO 1 ANO',   border: 'rgba(51,65,85,.85)',   bg: 'rgba(2,6,23,.94)',   color: '#e2e8f0' },
    d90:     { key: 'd90',      icon: '🟠', label: 'PLANO 90 DIAS', border: 'rgba(234,88,12,.75)',  bg: 'rgba(26,15,0,.94)',  color: '#ffedd5' },
    d60:     { key: 'd60',      icon: '🟣', label: 'PLANO 60 DIAS', border: 'rgba(124,58,237,.75)', bg: 'rgba(30,27,75,.94)', color: '#ede9fe' },
    d30:     { key: 'd30',      icon: '🔵', label: 'PLANO 30 DIAS', border: 'rgba(37,99,235,.75)',  bg: 'rgba(15,23,42,.94)', color: '#dbeafe' },
    mensal:  { key: 'mensal',   icon: '🔁', label: 'MENSAL',        border: 'rgba(13,148,136,.75)', bg: 'rgba(4,47,46,.94)',  color: '#ccfbf1' },
    generic: { key: 'generico', icon: '●',  label: '',              border: 'rgba(110,200,130,.45)', bg: 'rgba(10,24,13,.92)', color: '#bfe8c8' }
  };
  function planStyleFor(s) {
    var note = String((s && s.planNote) || '').toLowerCase();
    if (note.indexOf('vital') >= 0) return PLAN_STYLES.vital;
    if (!s || !s.untilIso) return PLAN_STYLES.generic;
    if (note.indexOf('ano') >= 0 || note.indexOf('365') >= 0) return PLAN_STYLES.ano;
    if (note.indexOf('90') >= 0) return PLAN_STYLES.d90;
    if (note.indexOf('60') >= 0) return PLAN_STYLES.d60;
    if (note.indexOf('30') >= 0) return PLAN_STYLES.d30;
    if (note.indexOf('mensal') >= 0) return PLAN_STYLES.mensal;
    return PLAN_STYLES.generic;
  }
  function activeHide() { if (activeEl) activeEl.style.display = 'none'; }
  function activeShow(s) {
    try { localStorage.removeItem('negrets_st_badge_at'); } catch (e) {}
    if (activeEl) activeHide();
  }

  /* v1.9.9.2: LICENSE() agora SEMPRE expõe untilIso / daysLeft / licensedUntil
     — é daqui que o PAINEL DO DIA lê o "Vencimento:". Antes, se o servidor
     mandasse licensedUntil em vez de untilIso, vinha undefined e caía no — */
  window.NEGRETS_LICENSE = function () {
    if (!syncedOnce || !state) return null;
    var out = JSON.parse(JSON.stringify(state));
    if (!out.untilIso) out.untilIso = pickUntilIso(out);
    if (out.untilIso) {
      out.licensedUntil = out.untilIso;
      out.validUntil = out.untilIso;
      var d = diasRestantesDe(out.untilIso);
      if (d != null) out.daysLeft = d;
    }
    return out;
  };
  window.NEGRETS_SELO = function () {
    if (!syncedOnce || !state) return null;
    if (state.mode === 'trial') {
      var tl = 'TRIAL';
      if (typeof state.daysLeft === 'number') tl += ' · ' + state.daysLeft + (state.daysLeft === 1 ? ' dia' : ' dias');
      var ttxt = tl + (state.untilIso ? ' · até ' + fmtDate(state.untilIso) : '');
      return { key: 'trial', icon: '💎', label: tl, txt: ttxt, clientOk: false };
    }
    if (state.mode !== 'licensed') return null;
    // v1.9.9.2: volta a mostrar a data no selo — o PAINEL DO DIA precisa dela
    // e o v1.8.1 que escondia foi o que gerou o "Vencimento: —"
    if (state.tipo === 'vitalicio' || String(state.planNote || '').toLowerCase().indexOf('vital') >= 0) {
      return { key: 'ativo', icon: '', label: 'ATIVADO', txt: 'ATIVADO \u2705 · VITALÍCIA', clientOk: true, untilIso: null, daysLeft: null };
    }
    if (state.untilIso) {
      var txt = 'ATIVADO \u2705 · vence em ' + fmtDate(state.untilIso);
      if (typeof state.daysLeft === 'number') txt += ' (restam ' + state.daysLeft + ' dias)';
      return { key: 'ativo', icon: '', label: 'ATIVADO', txt: txt, clientOk: true, untilIso: state.untilIso, daysLeft: state.daysLeft };
    }
    return { key: 'ativo', icon: '', label: 'ATIVADO', txt: 'ATIVADO \u2705', clientOk: true };
  };

  window.NEGRETS_SYNC = function () {
    return sync().then(function () { apply(state); return window.NEGRETS_LICENSE(); });
  };
  window.NEGRETS_ATIVAR = function () { lockOpen(); };
  window.NEGRETS_REDEEM = function (chave) {
    return api('/api/lic/ativar-chave', {
      body: JSON.stringify(Object.assign({ did: DID, chave: String(chave || '') }, appCfg()))
    }).then(function (j) {
      // v1.9.9.2: a resposta da chave também pode trazer o vencimento solto
      var raw = j.state || j;
      if (raw && !raw.untilIso && j.licensedUntil) raw.untilIso = j.licensedUntil;
      state = normalizeState(raw);
      syncedOnce = true;
      cacheWrite(state);
      apply(state);
      return window.NEGRETS_LICENSE();
    });
  };

  function scrubLegacySelo() {
    try {
      var els = document.querySelectorAll('#seloLicenca,#seloIcone,#seloTexto,[id*="seloLicenca"]');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }
    } catch (e) {}
  }

  function pwaStandalone() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        navigator.standalone === true;
    } catch (e) { return false; }
  }
  function pwaBtnShow() {
    var b = $('installBtn');
    if (b) b.classList.add('show');
  }
  function pwaHelpHide() {
    if (pwaOvEl) { pwaOvEl.remove(); pwaOvEl = null; }
  }
  function pwaHelpShow() {
    injectCss();
    if (pwaOvEl) return;
    var ua = navigator.userAgent || '';
    var ios = /iphone|ipad|ipod/i.test(ua);
    var steps = ios
      ? 'No <b>iPhone/iPad (Safari)</b>: toque no ícone <b>Compartilhar</b> (quadrado com a seta) e depois em <b>“Adicionar à Tela de Início”</b>.'
      : /android/i.test(ua)
        ? 'No <b>Chrome do Android</b>: abra o menu <b>⋮</b> no canto superior direito e toque em <b>“Instalar app”</b> (ou “Adicionar à tela inicial”).'
        : 'No <b>computador (Chrome/Edge)</b>: clique no ícone de instalação na barra de endereço, ou abra o menu <b>⋮</b> e escolha <b>“Instalar NEGRET\u2019S…”</b>.';
    var secure = window.isSecureContext !== false ||
      /localhost|127\.0\.0\.1/.test(location.hostname);
    var obs = secure ? '' :
      '<br><br><b>Dica:</b> a instalação automática exige acesso seguro (https:// ou http://localhost). ' +
      'No iPhone a opção “Adicionar à Tela de Início” funciona em qualquer endereço.';
    pwaOvEl = h('div', { id: 'licPwaOv' });
    var inner = h('div', { class: 'lic-in' });
    inner.innerHTML = LOGO +
      '<h1 class="lic-t" style="font-size:15px">INSTALAR O SISTEMA</h1>' +
      '<p class="lic-s">Adicione o NEGRET\u2019S à tela inicial para abrir como aplicativo, em tela cheia e com ícone próprio.</p>' +
      '<p class="lic-s" style="text-align:left">' + steps + obs + '</p>';
    var ok = h('button', { class: 'lic-btn', type: 'button' }, 'ENTENDI');
    ok.onclick = pwaHelpHide;
    inner.appendChild(ok);
    pwaOvEl.appendChild(inner);
    pwaOvEl.onclick = function (e) { if (e.target === pwaOvEl) pwaHelpHide(); };
    document.body.appendChild(pwaOvEl);
  }
  function pwaInit() {
    if (!$('installBtn')) return;
    window.addEventListener('appinstalled', pwaHelpHide);
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      var b = t && t.closest ? t.closest('#installBtn') : (t && t.id === 'installBtn' ? t : null);
      if (!b) return;
      if (pwaEvt) return;
      pwaHelpShow();
    }, false);
    setTimeout(function () {
      if (pwaEvt || pwaStandalone()) return;
      pwaBtnShow();
    }, 4000);
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    pwaEvt = e;
    pwaBtnShow();
  });

  function apply(st, opts) {
    state = st || state;
    var s = state;
    if (!s) return;
    if (s.mode === 'licensed' || s.mode === 'trial') {
      if (overlayEl) { overlayEl.classList.remove('on'); document.body.style.overflow = ''; }
      if (s.mode === 'trial' && typeof s.daysLeft === 'number' && s.daysLeft >= 0) {
        activeHide();
        if (!bannerDismissed()) bannerShow(s.daysLeft);
      } else if (bannerEl) bannerEl.style.display = 'none';
      if (s.mode === 'licensed') activeShow(s); else activeHide();
    } else {
      activeHide();
      if (bannerEl) bannerEl.style.display = 'none';
      lockOpen(opts);
    }
    scrubLegacySelo();
    try { window.dispatchEvent(new CustomEvent('negrets-lic')); } catch (e) {}
  }

  function boot() {
    DID = didGet();
    injectCss();
    scrubLegacySelo();
    window.addEventListener('load', scrubLegacySelo);
    pwaInit();

    api('/api/lic/pubinfo').then(function (j) {
      if (j && j.price > 0) commerce.price = j.price;
      window.NEGRETS_COMPRICE = commerce.price;
      window.NEGRETS_BANNERS = (j && Array.isArray(j.banners)) ? j.banners : null;
      window.NEGRETS_PROMO = (j && j.promo) || null;
      window.NEGRETS_VAPID = (j && j.vapidPub) || null;
      window.NEGRETS_SUPORTE = (j && j.suporteZap) || commerce.suporteZap;
      try { if (typeof window.__negretsPromoHook === 'function') window.__negretsPromoHook(); } catch (e) {}
      try { pushAuto(); } catch (e) {}
    }).catch(function () {});

    var cached = cacheRead();
    if (cached && cached.state && cached.state.mode === 'trial' && !cached.state.untilIso) cached = null;
    // v1.9.9.2: cache de licença paga SEM data e SEM ser vitalício é lixo
    // do bug antigo — descarta pra forçar o sync buscar a data certa
    if (cached && cached.state && cached.state.mode === 'licensed' && !cached.state.untilIso && cached.state.tipo !== 'vitalicio' && !String(cached.state.planNote || '').toLowerCase().includes('vital')) {
      try { localStorage.removeItem(LS_LIC); } catch (e) {}
      cached = null;
    }
    var cacheFresh = cached && (Date.now() - cached.at) < GRACE_MS;
    if (cached && cached.state) state = normalizeState(cached.state);

    sync().then(function () {
      apply(state);
    }).catch(function () {
      if (cached && cached.state) {
        if (cached.state.mode === 'locked' || !cacheFresh) {
          state = normalizeState(cached.state);
          lockOpen({ offline: true });
        }
      } else {
      }
    });

    setInterval(function () { sync().then(function () { apply(state); }).catch(function () {}); }, 5 * 60 * 1000);
    window.addEventListener('online', function () {
      sync().then(function () { apply(state); }).catch(function () {});
    });
    var lastVis = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var now = Date.now();
      if (now - lastVis < 2 * 60 * 1000) return;
      lastVis = now;
      sync().then(function () { apply(state); }).catch(function () {});
    });
  }

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  function pushSwReg() {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().then(function (r) {
      return r || navigator.serviceWorker.register('./sw.js');
    }).catch(function () { return null; });
  }
  function pushB64ParaBytes(b64url) {
    var b = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var raw = atob(b);
    var arr = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }
  window.__negretsPushAtivar = function (done) {
    var cb = done || function () {};
    if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return cb({ ok: false, why: 'sem-suporte' });
    if (!window.NEGRETS_VAPID) return cb({ ok: false, why: 'sem-vapid' });
    Notification.requestPermission().then(function (p) {
      if (p !== 'granted') return cb({ ok: false, why: 'permissao' });
      pushSwReg().then(function (reg) {
        if (!reg) return cb({ ok: false, why: 'sw' });
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushB64ParaBytes(window.NEGRETS_VAPID) })
          .then(function (sub) {
            var j = sub.toJSON();
            return fetch('/api/lic/push/subscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ endpoint: j.endpoint, keys: j.keys, loja: window.NEGRETS_LOJANOME || '' })
            });
          })
          .then(function () {
            try { localStorage.setItem('negrets_push_on', '1'); } catch (e) {}
            cb({ ok: true });
          })
          .catch(function () { cb({ ok: false, why: 'subscribe' }); });
      });
    }).catch(function () { cb({ ok: false, why: 'permissao' }); });
  };
  function pushAuto() {
    if (!('Notification' in window) || !window.NEGRETS_VAPID) return;
    if (Notification.permission !== 'granted') return;
    try { if (localStorage.getItem('negrets_push_on') === '1') return; } catch (e) {}
    window.__negretsPushAtivar(function () {});
  }

  ready(boot);
})();
