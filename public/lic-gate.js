/* ================================================================
   NEGRET'S — CAMADA DE LICENCIAMENTO v1.6 CORRIGIDA
   - SEM bypass de dono/master — selo espelha exatamente o painel
   - Planos: TRIAL / 30 / 60 / 90 / 1 ano / vitalício
   - scrubLegacySelo() apaga o bloco manual velho "VITALÍCIA" fixo
   - renderSeloLimpo() repinta .seloLic a cada sync (5 min)
   ================================================================ */
(function () {
  'use strict';

  var LS_DID = 'negrets_did';
  var LS_LIC = 'negrets_lic_v1';
  var GRACE_MS = 72 * 3600 * 1000;
  var DID = null;

  var state = null;
  var commerce = { price: 147, trialDays: 30, mpMode: 'demo' };
  var overlayEl = null, bannerEl = null, activeEl = null, pwaOvEl = null;
  var pwaEvt = null;
  var syncedOnce = false;
  var currentPayId = null, pollTimer = null, payPollTries = 0;
  var syncing = false;

  /* ---------------- helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function money(v) { return 'R$ ' + (+v || 0).toFixed(2).replace('.', ','); }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString('pt-BR'); } catch (e) { return '—'; }
  }
  function brlDigits(s) { return String(s || '').replace(/\D/g, ''); }

  /* ---------------- FIX v1.6: selo dinâmico ---------------- */
  // Apaga o selo manual velho que tinha VITALÍCIA fixo no HTML
  function scrubLegacySelo() {
    try {
      // 1. Bloco antigo por ID
      var old = $('seloLicenca');
      if (old) old.remove();
      // 2. Qualquer elemento que ainda tenha o texto fixo VITALÍCIA mas não foi pintado pelo gate
      document.querySelectorAll('.seloLic, [data-selo-lic]').forEach(function (el) {
        if (el.dataset.licGate === 'ok') return;
        var t = (el.textContent || '').toUpperCase();
        if (t.indexOf('VITAL') !== -1 || t.indexOf('LICENÇA ATIVADA') !== -1) {
          el.textContent = '';
        }
      });
      // 3. Texto solto "LICENÇA ATIVADA • VITALÍCIA" em spans sem classe
      document.querySelectorAll('span, div, p').forEach(function (el) {
        if (el.children.length === 0 && el.dataset.licGate !== 'ok') {
          var txt = (el.textContent || '').trim().toUpperCase();
          if (txt === 'LICENÇA ATIVADA • VITALÍCIA' || txt === 'LICENCA ATIVADA • VITALICIA') {
            el.remove();
          }
        }
      });
    } catch (e) {}
  }

  // Normaliza o plano que vem do painel: "60", "60 dias", "60 DIAS", "vitalicio", etc.
  function normPlan(p) {
    var s = String(p || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (s.indexOf('vital') !== -1) return 'vitalicio';
    if (s.indexOf('trial') !== -1) return 'trial';
    if (s === '365' || s.indexOf('1ano') !== -1 || s.indexOf('12mes') !== -1) return '1ano';
    if (s.indexOf('90') !== -1) return '90';
    if (s.indexOf('60') !== -1) return '60';
    if (s.indexOf('30') !== -1) return '30';
    if (s.indexOf('mensal') !== -1) return '30';
    return s || '';
  }

  // Escreve o selo com o que está NO PAINEL. Sem exceção, nem pro dono.
  function seloTexto() {
    if (!state) return '';
    // TRIAL tem prioridade: se está em trial, mostra TRIAL
    if (state.mode === 'trial' || normPlan(state.plan) === 'trial' || state.isTrial) {
      var d = state.daysLeft != null ? state.daysLeft : (state.trialLeft != null ? state.trialLeft : commerce.trialDays);
      return '💎 TRIAL · ' + d + ' dias';
    }
    var plan = normPlan(state.plan || state.plano || state.type);
    if (plan === 'vitalicio') return '👑 VITALÍCIA';
    if (plan === '1ano') return 'ATIVADA • 1 ANO';
    if (plan === '90') return 'ATIVADA • 90 DIAS';
    if (plan === '60') return 'ATIVADA • 60 DIAS';
    if (plan === '30') return 'ATIVADA • 30 DIAS';
    // Fallback: usa daysLeft se o painel mandou
    if (state.daysLeft != null && state.daysLeft > 0 && state.daysLeft <= 365) {
      return 'ATIVADA • ' + state.daysLeft + ' DIAS';
    }
    if (state.status === 'active' || state.active) return 'ATIVADA';
    return '';
  }

  function renderSeloLimpo() {
    try {
      scrubLegacySelo();
      var txt = seloTexto();
      if (!txt) return;
      document.querySelectorAll('.seloLic, [data-selo-lic]').forEach(function (el) {
        el.dataset.licGate = 'ok';
        el.textContent = txt;
      });
      // Avisa o app.html pra repintar também
      document.dispatchEvent(new CustomEvent('negrets-lic', { detail: state }));
    } catch (e) {}
  }

  /* ---------------- device id ---------------- */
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
    try { document.cookie = 'negrets_did=' + encodeURIComponent(d) + '; Max-Age=63072000; Path=/; SameSite=Lax'; } catch (e) {}
  }

  function appCfg() {
    try {
      var db = JSON.parse(localStorage.getItem('negrets_v6') || '{}');
      var loja = (db.config && db.config.loja) || {};
      return { name: String(loja.nome || '').trim().slice(0, 80), zap: brlDigits(loja.zap).slice(0, 15), cnpj: brlDigits(loja.cnpj).slice(0, 14) };
    } catch (e) { return { name: '', zap: '', cnpj: '' }; }
  }
  function cacheRead() { try { return JSON.parse(localStorage.getItem(LS_LIC) || 'null'); } catch (e) { return null; } }
  function cacheWrite(st) { try { localStorage.setItem(LS_LIC, JSON.stringify({ state: st, at: Date.now() })); } catch (e) {} }

  /* ---------------- API ---------------- */
  function api(path, opts) {
    opts = opts || {};
    opts.cache = 'no-store';
    if (opts.body) { opts.method = opts.method || 'POST'; opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}); }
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
    return api('/api/lic/sync', { body: JSON.stringify(Object.assign({ did: DID }, appCfg())) })
      .then(function (j) {
        state = j.state;
        syncedOnce = true;
        if (j.commerce) commerce = j.commerce;
        cacheWrite(state);
        renderSeloLimpo();
        updateUI();
        return j;
      }).finally(function () { syncing = false; });
  }

  /* ---------------- estilos (igual ao original) ---------------- */
  function injectCss() {
    if ($('licGateCss')) return;
    var css = [
      '#licOverlay{position:fixed;inset:0;z-index:999999;background:#080808;display:none;align-items:flex-start;justify-content:center;overflow-y:auto;padding:28px 16px calc(28px + env(safe-area-inset-bottom,0px));}',
      '#licOverlay.on{display:flex}',
      '.lic-in{width:100%;max-width:420px;text-align:center;position:relative}',
      '.lic-logo{filter:drop-shadow(0 0 16px rgba(212,175,55,.25));margin-bottom:14px}',
      '.lic-t{font-family:Cinzel,Georgia,serif;font-size:17px;letter-spacing:.18em;color:#d4af37;margin:0 0 8px}',
      '.lic-s{font-family:Jost,"Segoe UI",sans-serif;color:#8f897a;font-size:13.5px;line-height:1.6;margin:0 auto 4px;max-width:340px}',
      '.lic-price{font-family:Cinzel,Georgia,serif;color:#ece7dc;font-size:25px;font-weight:700;margin:12px 0 2px}',
      '.lic-price small{display:block;font-family:Jost,sans-serif;font-size:11px;letter-spacing:.2em;color:#8f897a;font-weight:400;margin-top:3px}',
      '.lic-card{background:#121212;border:1px solid #1e1e1e;border-radius:16px;padding:16px;margin-top:14px}',
      '.lic-qr{background:#fff;border-radius:14px;padding:12px;display:inline-block;margin-bottom:12px}',
      '.lic-qr img{display:block;width:218px;height:218px;image-rendering:pixelated}',
      '.lic-code{background:#0a0a0a;border:1px dashed #2c2718;border-radius:12px;padding:9px 11px;font-size:10.5px;word-break:break-all;color:#b6b0a0;line-height:1.45;max-height:92px;overflow-y:auto;font-family:monospace;text-align:left}',
      '.lic-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;border-radius:13px;padding:13px 16px;font-weight:600;font-size:13.5px;letter-spacing:.1em;font-family:Jost,sans-serif;cursor:pointer}',
      '.lic-btn.ghost{background:none;border:1px solid #2e2a1f;color:#d4af37}',
      '.lic-btn.sm{padding:10px 12px;font-size:12.5px}',
      '.lic-demo{display:inline-block;font-size:10px;letter-spacing:.14em;color:#e8a44c;border:1px solid rgba(232,164,76,.5);background:rgba(232,164,76,.08);border-radius:99px;padding:4px 10px;margin-bottom:10px}',
      '.lic-err{background:rgba(224,112,112,.1);border:1px solid rgba(224,112,112,.4);color:#ffb3b3;border-radius:12px;padding:9px 12px;font-size:12.5px;margin-top:10px;display:none;text-align:center}',
      '.lic-foot{color:#5d594e;font-size:10px;letter-spacing:.16em;margin-top:16px;font-family:Jost,sans-serif}',
      '.lic-spin{width:32px;height:32px;border:3px solid #26241d;border-top-color:#d4af37;border-radius:99px;animation:licSp 1s linear infinite;margin:26px auto}',
      '@keyframes licSp{to{transform:rotate(360deg)}}',
      '.lic-keyrow{display:flex;gap:8px;margin-top:10px}',
      '.lic-keyrow input{flex:1;min-width:0;background:#0d0d0d;border:1px solid #242218;border-radius:12px;padding:11px 13px;color:#ece7dc;font-family:Jost,sans-serif;font-size:14px;outline:none;text-transform:uppercase}',
      '#licBanner{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:80;display:none;align-items:center;gap:10px;width:min(94vw,540px);background:#141208;border:1px solid rgba(212,175,55,.55);border-radius:14px;padding:9px 12px;color:#efe8cf;font-family:Jost,"Segoe UI",sans-serif;font-size:12.5px;box-shadow:0 8px 26px rgba(0,0,0,.55)}',
      '#licBanner.urgent{background:#1a0e08;border-color:rgba(232,164,76,.7)}',
      '#licBanner .lb{flex:1;line-height:1.35}#licBanner b{color:#d4af37}',
      '#licBanner button{flex:0 0 auto;background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;border-radius:10px;padding:8px 12px;font-weight:700;font-size:11.5px;cursor:pointer}',
      '#licBanner .bx{flex:0 0 auto;background:none;border:0;color:#8f897a;font-size:17px;cursor:pointer;padding:2px 4px}',
      '#licActive{position:fixed;left:10px;bottom:calc(64px + env(safe-area-inset-bottom,0px));z-index:45;display:none;align-items:center;gap:7px;max-width:72vw;background:rgba(10,24,13,.92);border:1px solid rgba(110,200,130,.45);border-radius:99px;padding:6px 9px 6px 11px;color:#bfe8c8;font-family:Jost,"Segoe UI",sans-serif;font-size:11px}',
      '.lic-steps{display:flex;gap:6px;justify-content:center;margin-top:10px;flex-wrap:wrap}',
      '.lic-steps span{font-size:10px;color:#8f897a;border:1px solid #242218;border-radius:99px;padding:4px 9px}'
    ].join('');
    var st = document.createElement('style'); st.id = 'licGateCss'; st.textContent = css; document.head.appendChild(st);
  }

  var LOGO = '<svg class="lic-logo" width="58" height="58" viewBox="0 0 72 72"><path d="M36 4 68 36 36 68 4 36Z" fill="#080808" stroke="#d4af37" stroke-width="3"/><path d="M36 16 56 36 36 56 16 36Z" fill="none" stroke="#d4af37" stroke-width="1.4"/><text x="36" y="48" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#d4af37" text-anchor="middle">N</text></svg>';

  /* ---------------- bloqueio / Pix (igual ao original) ---------------- */
  function lockOpen(opts) {
    opts = opts || {};
    if (!overlayEl) { overlayEl = h('div', { id: 'licOverlay' }); document.body.appendChild(overlayEl); }
    document.body.style.overflow = 'hidden';
    overlayEl.classList.add('on');
    var inner = h('div', { class: 'lic-in' });
    var title, sub;
    if (state && state.reason === 'blocked') { title = 'ACESSO SUSPENSO'; sub = 'Esta licença foi suspensa pelo administrador.<br>Fale com o suporte NEGRET\u2019S.'; }
    else if (state && state.reason === 'license_over') { title = 'MENSALIDADE PENDENTE'; sub = 'Sua licença venceu em <b style="color:#ece7dc">' + fmtDate(state.untilIso) + '</b>.<br>Pague o Pix abaixo e libera na hora.'; }
    else if (opts.offline) { title = 'SEM CONEXÃO'; sub = 'Não foi possível verificar sua licença.<br>Reconecte e toque em tentar de novo.'; }
    else { title = 'SEU TESTE GRATUITO TERMINOU'; sub = 'Assine para continuar usando o sistema completo.<br>Seus dados continuam salvos neste aparelho.'; }
    inner.innerHTML = LOGO + '<h1 class="lic-t">' + title + '</h1><p class="lic-s">' + sub + '</p>';
    overlayEl.innerHTML = ''; overlayEl.appendChild(inner);
    if (state && state.reason === 'blocked') { inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA")); return; }
    if (opts.offline) { var b0 = h('button', { class: 'lic-btn', type: 'button' }, 'TENTAR DE NOVO'); b0.onclick = function () { location.reload(); }; inner.appendChild(b0); return; }
    var priceBox = h('div', { class: 'lic-price' }, money(commerce.price) + '<small>POR MÊS · RENOVAÇÃO VIA PIX</small>'); inner.appendChild(priceBox);
    var card = h('div', { class: 'lic-card' }); inner.appendChild(card);
    if (commerce.mpMode === 'demo') card.appendChild(h('div', { class: 'lic-demo' }, 'MODO DEMONSTRAÇÃO — QR DE TESTE'));
    card.appendChild(h('div', { class: 'lic-steps' }, '<span>1 · Escaneie ou copie o Pix</span><span>2 · Pague no app do banco</span><span>3 · Toque em VERIFICAR</span>'));
    var err = h('div', { class: 'lic-err' }); inner.appendChild(err);
    var qrZone = h('div'); qrZone.innerHTML = '<div class="lic-spin"></div>'; card.appendChild(qrZone);
    var btnVerify = h('button', { class: 'lic-btn', type: 'button', style: 'display:none' }, 'JÁ PAGUEI — VERIFICAR AGORA');
    btnVerify.onclick = function () { checkPay(true); };
    var btnKey = h('button', { class: 'lic-btn ghost', type: 'button' }, 'TENHO UMA CHAVE DE ATIVAÇÃO');
    var keyRow = h('div', { class: 'lic-keyrow', style: 'display:none' });
    var keyInput = h('input', { placeholder: 'NEG-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false' });
    var keyBtn = h('button', { class: 'lic-btn sm ghost', type: 'button', style: 'margin-top:0;width:auto' }, 'ATIVAR');
    keyBtn.onclick = function () {
      var k = keyInput.value.trim().toUpperCase(); if (!k) return;
      keyBtn.disabled = true; keyBtn.textContent = '...';
      api('/api/lic/redeem', { body: JSON.stringify({ did: DID, key: k }) })
        .then(function (j) { success(j && j.state); })
        .catch(function (e) { showErr(e.message); keyBtn.disabled = false; keyBtn.textContent = 'ATIVAR'; });
    };
    keyRow.appendChild(keyInput); keyRow.appendChild(keyBtn);
    btnKey.onclick = function () { keyRow.style.display = keyRow.style.display === 'none' ? 'flex' : 'none'; if (keyRow.style.display !== 'none') keyInput.focus(); };
    api('/api/lic/pay', { body: JSON.stringify({ did: DID }) }).then(function (j) {
      currentPayId = j.payId; payPollTries = 0; qrZone.innerHTML = '';
      var qr = h('div', { class: 'lic-qr' }); var img = h('img', { alt: 'Pix QR Code' }); img.src = 'data:image/png;base64,' + j.qrBase64; qr.appendChild(img); qrZone.appendChild(qr);
      if (j.demo) qrZone.appendChild(h('div', { class: 'lic-demo', style: 'margin:0 0 10px' }, 'PAGAMENTO SIMULADO (DEMONSTRAÇÃO)'));
      qrZone.appendChild(h('div', { class: 'lic-code' }, (j.copiaCola || '').replace(/</g, '&lt;')));
      var btnCopy = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'COPIAR CÓDIGO PIX (COPIA E COLA)');
      btnCopy.onclick = function () { copyText(j.copiaCola || '').then(function () { btnCopy.textContent = 'CÓDIGO COPIADO ✔'; setTimeout(function () { btnCopy.textContent = 'COPIAR CÓDIGO PIX (COPIA E COLA)'; }, 2200); }); };
      qrZone.appendChild(btnCopy); btnVerify.style.display = ''; card.appendChild(btnVerify); card.appendChild(btnKey); card.appendChild(keyRow); startPoll();
    }).catch(function (e) {
      qrZone.innerHTML = '<p class="lic-s">' + (e.message || 'Falha ao gerar o Pix.') + '</p>';
      var retry = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'GERAR NOVAMENTE');
      retry.onclick = function () { overlayEl.classList.remove('on'); overlayEl = null; lockOpen(); }; qrZone.appendChild(retry);
    });
    var canLeave = !opts.offline && state && state.mode === 'trial';
    var btnExit = h('button', { class: 'lic-btn ghost', type: 'button' }, canLeave ? 'SAIR — VOLTAR AO SISTEMA' : 'SAIR');
    btnExit.onclick = function () {
      if (canLeave) { overlayEl.classList.remove('on'); document.body.style.overflow = ''; overlayEl = null; return; }
      window.close();
      setTimeout(function () {
        if (!overlayEl) return;
        var bye = h('div', { class: 'lic-in' });
        bye.innerHTML = LOGO + '<h1 class="lic-t">VOCÊ JÁ PODE FECHAR ESTA ABA</h1><p class="lic-s">O sistema permanece bloqueado até a ativação.</p>';
        var back = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'VOLTAR PARA O PAGAMENTO'); back.onclick = function () { lockOpen(); }; bye.appendChild(back);
        overlayEl.innerHTML = ''; overlayEl.appendChild(bye);
      }, 400);
    };
    inner.appendChild(btnExit);
    inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA"));
  }

  function showErr(m) { var e = document.querySelector('#licOverlay .lic-err'); if (e) { e.textContent = m; e.style.display = 'block'; } }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(function () { return legacyCopy(t); });
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); }
  function startPoll() { stopPoll(); pollTimer = setInterval(function () { payPollTries++; if (payPollTries > 40) { stopPoll(); return; } checkPay(false); }, 8000); }
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function checkPay(manual) {
    if (!currentPayId) return Promise.resolve();
    return api('/api/lic/check', { body: JSON.stringify({ did: DID, payId: currentPayId }) })
      .then(function (j) { if (j.paid) success(j.state); else if (manual) showErr('Pagamento ainda não confirmado. Aguarde e tente de novo.'); })
      .catch(function (e) { if (manual) showErr(e.message); });
  }
  function success(newState) {
    if (newState) { state = newState; cacheWrite(state); }
    stopPoll();
    if (overlayEl) { overlayEl.classList.remove('on'); document.body.style.overflow = ''; overlayEl = null; }
    renderSeloLimpo();
    updateUI();
    sync();
  }

  /* ---------------- banner / selo verde / PWA ---------------- */
  function isInstalled() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true || document.referrer.indexOf('android-app://') === 0;
  }
  function updateUI() {
    if (!state) return;
    // Banner de trial
    if (!bannerEl) { bannerEl = h('div', { id: 'licBanner' }); document.body.appendChild(bannerEl); }
    if (state.mode === 'trial') {
      bannerEl.style.display = 'flex';
      bannerEl.innerHTML = '<div class="lb">Teste gratuito — <b>restam ' + (state.daysLeft != null ? state.daysLeft : commerce.trialDays) + ' dias</b></div><button type="button">ASSINAR</button><button type="button" class="bx">×</button>';
      bannerEl.querySelector('button').onclick = function () { lockOpen({}); };
      bannerEl.querySelector('.bx').onclick = function () { bannerEl.style.display = 'none'; };
    } else { bannerEl.style.display = 'none'; }
    // Selo verde SISTEMA ATIVO — só com licença paga
    var clientOk = state.mode !== 'trial' && state.status !== 'blocked' && state.reason !== 'blocked';
    if (!activeEl) { activeEl = h('div', { id: 'licActive' }); document.body.appendChild(activeEl); }
    if (clientOk) { activeEl.style.display = 'flex'; activeEl.innerHTML = '<span class="ic">✅</span><span class="atxt">SISTEMA ATIVO · ' + seloTexto() + '</span>'; }
    else { activeEl.style.display = 'none'; }
    // Bloqueio
    if (state.blocked || state.reason === 'blocked' || state.reason === 'license_over' || (state.mode === 'trial' && state.daysLeft <= 0)) {
      lockOpen({});
    }
    // Esconde botão Instalar se já está instalado
    if (isInstalled()) {
      document.querySelectorAll('[data-pwa-install], .btn-install, #btnInstalar').forEach(function (b) { b.style.display = 'none'; });
    }
  }

  /* ---------------- init ---------------- */
  function init() {
    DID = didGet();
    injectCss();
    scrubLegacySelo(); // limpa o VITALÍCIA fixo logo no carregamento
    var cached = cacheRead();
    if (cached && cached.state) { state = cached.state; renderSeloLimpo(); updateUI(); }
    // Offline: se não tem cache recente, espera o sync
    sync().catch(function () {
      var c = cacheRead();
      if (c && c.state && (Date.now() - c.at) < GRACE_MS) { state = c.state; renderSeloLimpo(); updateUI(); }
      else if (!syncedOnce) { lockOpen({ offline: true }); }
    });
    setInterval(function () { sync().catch(function () {}); }, 5 * 60 * 1000); // sync a cada 5 min
    // Captura prompt PWA
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pwaEvt = e; });
    window.addEventListener('appinstalled', function () {
      document.querySelectorAll('[data-pwa-install], .btn-install, #btnInstalar').forEach(function (b) { b.style.display = 'none'; });
    });
    // Observa se o app.html recriar o selo velho depois
    try {
      var obs = new MutationObserver(function () { scrubLegacySelo(); renderSeloLimpo(); });
      obs.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
