/* NEGRET'S — lic-gate.js v1.12 COMPLETO - É SÓ COLAR POR CIMA DE TUDO */
(function () {
  'use strict';
  var LS_DID = 'negrets_did';
  var LS_LIC = 'negrets_lic_v1';
  var LS_TRUST = 'negrets_trust_until';
  var LS_TRUST_USED = 'negrets_trust_used';
  var GRACE_MS = 72 * 3600 * 1000;
  var TRUST_MS = 10 * 60 * 1000;
  var DID = null;
  var state = null;
  var commerce = { price: 29.90, trialDays: 30, mpMode: 'demo' };
  var overlayEl = null;
  var currentPayId = null, pollTimer = null;
  var syncing = false;
  var trustRemindTimer = null;
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, html) { var e = document.createElement(tag); if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  function money(v) { return 'R$ ' + (+v || 0).toFixed(2).replace('.', ','); }
  function fmtDate(iso) { try { return new Date(iso).toLocaleDateString('pt-BR'); } catch (e) { return '—'; } }
  function brlDigits(s) { return String(s || '').replace(/\D/g, ''); }
  function didGet() {
    var d = null;
    try { d = localStorage.getItem(LS_DID); } catch (e) {}
    if (!d) { var m = document.cookie.match(/(?:^|;\s*)negrets_did=([^;]+)/); if (m) d = decodeURIComponent(m[1]); }
    if (!d || !/^[A-Za-z0-9_-]{8,64}$/.test(d)) { d = 'D' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); }
    didSet(d); return d;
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
  function trustActive() { try { var u = parseInt(localStorage.getItem(LS_TRUST) || '0', 10); return !!(u && Date.now() < u); } catch (e) { return false; } }
  function trustLeftMin() { try { var u = parseInt(localStorage.getItem(LS_TRUST) || '0', 10); if (!u) return 0; return Math.max(0, Math.ceil((u - Date.now()) / 60000)); } catch (e) { return 0; } }
  function trustJaUsou() { try { return localStorage.getItem(LS_TRUST_USED) === '1'; } catch (e) { return false; } }
  function api(path, opts) {
    opts = opts || {}; opts.cache = 'no-store';
    if (opts.body) { opts.method = opts.method || 'POST'; opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {}); }
    return fetch(path, opts).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var err = new Error(j.error || ('HTTP ' + r.status)); err.payload = j; throw err; } return j; }); });
  }
  function sync() {
    if (syncing) return Promise.resolve(); syncing = true;
    return api('/api/lic/sync', { body: JSON.stringify(Object.assign({ did: DID }, appCfg())) }).then(function (j) {
      state = j.state; if (j.commerce) commerce = j.commerce; cacheWrite(state);
      try { document.dispatchEvent(new CustomEvent('negrets-lic', { detail: state })); } catch (e) {}
      return j;
    }).finally(function () { syncing = false; });
  }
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
      '.lic-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;border-radius:13px;padding:13px 16px;font-weight:600;font-size:13.5px;letter-spacing:.1em;font-family:Jost,sans-serif;cursor:pointer;text-decoration:none}',
      '.lic-btn.ghost{background:none;border:1px solid #2e2a1f;color:#d4af37}',
      '.lic-btn.sm{padding:10px 12px;font-size:12.5px}',
      '.lic-btn.wpp{background:#25D366 !important;color:#000 !important}',
      '.lic-demo{display:inline-block;font-size:10px;letter-spacing:.14em;color:#e8a44c;border:1px solid rgba(232,164,76,.5);background:rgba(232,164,76,.08);border-radius:99px;padding:4px 10px;margin-bottom:10px}',
      '.lic-err{background:rgba(224,112,112,.1);border:1px solid rgba(224,112,112,.4);color:#ffb3b3;border-radius:12px;padding:9px 12px;font-size:12.5px;margin-top:10px;display:none;text-align:center}',
      '.lic-foot{color:#5d594e;font-size:10px;letter-spacing:.16em;margin-top:16px;font-family:Jost,sans-serif}',
      '.lic-spin{width:32px;height:32px;border:3px solid #26241d;border-top-color:#d4af37;border-radius:99px;animation:licSp 1s linear infinite;margin:26px auto}',
      '@keyframes licSp{to{transform:rotate(360deg)}}',
      '.lic-keyrow{display:flex;gap:8px;margin-top:10px}',
      '.lic-keyrow input{flex:1;min-width:0;background:#0d0d0d;border:1px solid #242218;border-radius:12px;padding:11px 13px;color:#ece7dc;font-family:Jost,sans-serif;font-size:14px;outline:none;text-transform:uppercase}',
      '.lic-info{background:#121212;border:1px solid #2e2a1f;border-radius:14px;padding:13px 14px;margin-top:14px;text-align:left}',
      '.lic-info b{display:block;font-size:10px;letter-spacing:.16em;color:#8f897a;font-family:Jost,sans-serif;margin-top:8px}',
      '.lic-info b:first-child{margin-top:0}',
      '.lic-info span{display:block;font-size:13px;color:#ece7dc;font-family:Jost,sans-serif;word-break:break-all;margin-top:2px}',
      '.lic-info .did{font-family:monospace;font-size:12px}',
      '.lic-steps{display:flex;gap:6px;justify-content:center;margin-top:10px;flex-wrap:wrap}',
      '.lic-steps span{font-size:10px;color:#8f897a;border:1px solid #242218;border-radius:99px;padding:4px 9px}',
      '.lic-trust-top{background:#1a0e08;border:1px solid #d4af37;border-radius:14px;padding:11px 12px;margin-bottom:12px}',
      '.lic-trust-top b{color:#e7c94f;font-size:14px;letter-spacing:.06em}',
      '.lic-trust-top p{color:#efe8cf;font-size:12.5px;margin:5px 0 0;line-height:1.5}'
    ].join('');
    var st = document.createElement('style'); st.id = 'licGateCss'; st.textContent = css; document.head.appendChild(st);
  }
  var LOGO = '<svg class="lic-logo" width="58" height="58" viewBox="0 0 72 72"><path d="M36 4 68 36 36 68 4 36Z" fill="#080808" stroke="#d4af37" stroke-width="3"/><path d="M36 16 56 36 36 56 16 36Z" fill="none" stroke="#d4af37" stroke-width="1.4"/><text x="36" y="48" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#d4af37" text-anchor="middle">N</text></svg>';
  var WPP_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="#000"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';
  function wppLink() {
    var cfg = appCfg();
    var msg = 'Olá! Meu acesso está pausado, pode me ajudar a regularizar?\n\nLoja: ' + (cfg.name || '-') + '\nCódigo do aparelho: ' + DID + '\nStatus: PAUSADO';
    return 'https://wa.me/5531982517147?text=' + encodeURIComponent(msg);
  }
  function infoBox() {
    var cfg = appCfg();
    var box = h('div', { class: 'lic-info' });
    box.innerHTML = '<b>SUA LOJA</b><span>' + (cfg.name ? cfg.name.replace(/</g, '&lt;') : '—') + '</span>' + '<b>CÓDIGO DO APARELHO</b><span class="did">' + DID + '</span>' + '<b>STATUS</b><span>PAUSADO</span>' + '<b>PLANO</b><span>' + money(commerce.price) + ' / MÊS</span>';
    return box;
  }
  // ===== TELA DE PAUSADO (a do seu print) =====
  function lockOpen(opts) {
    opts = opts || {};
    if (!overlayEl) { overlayEl = h('div', { id: 'licOverlay' }); document.body.appendChild(overlayEl); }
    document.body.style.overflow = 'hidden'; overlayEl.classList.add('on');
    var inner = h('div', { class: 'lic-in' });
    var title, sub;
    if (state && state.reason === 'blocked') {
      title = 'SEU ACESSO ESTÁ PAUSADO';
      sub = 'Olá! Tudo bem?<br>Seu acesso está pausado no momento. Pode ter sido só um esquecimento ou um imprevisto, e tá tudo bem.<br>Seus dados estão todos salvos.';
    } else if (state && state.reason === 'license_over') {
      title = 'MENSALIDADE PENDENTE';
      sub = 'Sua licença venceu em <b style="color:#ece7dc">' + fmtDate(state.untilIso) + '</b>.<br>Pague o Pix abaixo e o sistema libera na hora — seus dados estão todos salvos.';
    } else if (opts.offline) {
      title = 'SEM CONEXÃO'; sub = 'Não foi possível verificar sua licença agora.<br>Reconecte à internet e toque em tentar de novo.';
    } else {
      title = 'SEU TESTE GRATUITO TERMINOU'; sub = 'Assine para continuar usando o sistema completo.<br>Seus dados continuam salvos neste aparelho.';
    }
    inner.innerHTML = LOGO + '<h1 class="lic-t">' + title + '</h1>' + '<p class="lic-s">' + sub + '</p>';
    overlayEl.innerHTML = ''; overlayEl.appendChild(inner);
    if (state && state.reason === 'blocked') {
      inner.appendChild(infoBox());
      var btnWpp = h('a', { class: 'lic-btn wpp', href: wppLink(), target: '_blank', rel: 'noopener' }, '');
      btnWpp.innerHTML = WPP_ICON + '<span>FALAR NO WHATSAPP</span>'; inner.appendChild(btnWpp);
      if (!trustJaUsou()) {
        var btnTrust = h('button', { class: 'lic-btn', type: 'button' }, 'LIBERAR 10 MIN POR CONFIANÇA');
        btnTrust.onclick = function () {
          try { localStorage.setItem(LS_TRUST, String(Date.now() + TRUST_MS)); localStorage.setItem(LS_TRUST_USED, '1'); } catch (e) {}
          // NOVO v1.12: não vai direto pro painel, já abre a tela de ativação igual a primeira vez
          openTrustActivation();
        };
        inner.appendChild(btnTrust);
        inner.appendChild(h('p', { class: 'lic-s', style: 'margin-top:12px' }, 'Você ganha 10 minutos para usar o sistema e regularizar com a gente. Depois desse tempo, o acesso pausa de novo.'));
      } else {
        inner.appendChild(h('p', { class: 'lic-s', style: 'margin-top:12px;color:#e8a44c' }, 'Você já usou seus 10 minutos de confiança. Para voltar a usar, fale com a gente no WhatsApp que a gente libera pra você.'));
      }
      inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA"));
      return;
    }
    // Se não é blocked, mostra Pix normal (primeira ativação)
    openPayScreen(inner, opts);
  }
  // ===== TELA DE ATIVAÇÃO IGUAL A PRIMEIRA VEZ - USADA NOS 10 MIN =====
  function openTrustActivation() {
    if (!overlayEl) { overlayEl = h('div', { id: 'licOverlay' }); document.body.appendChild(overlayEl); }
    document.body.style.overflow = 'hidden'; overlayEl.classList.add('on');
    var inner = h('div', { class: 'lic-in' });
    var top = h('div', { class: 'lic-trust-top' });
    top.innerHTML = '<b>VOCÊ TEM ' + trustLeftMin() + ' MIN POR CONFIANÇA</b><p>Ative agora como se fosse a primeira vez para não pausar de novo. Seu Pix já está aqui embaixo, é só pagar.</p>';
    inner.innerHTML = LOGO + '<h1 class="lic-t">ATIVE AGORA</h1>';
    inner.appendChild(top);
    inner.appendChild(infoBox());
    overlayEl.innerHTML = ''; overlayEl.appendChild(inner);
    openPayScreen(inner, { isTrust: true });
    // Atualiza o contador a cada 10s
    var iv = setInterval(function () {
      var left = trustLeftMin();
      var b = top.querySelector('b');
      if (b) b.textContent = 'VOCÊ TEM ' + left + ' MIN POR CONFIANÇA';
      if (left <= 0) { clearInterval(iv); location.reload(); }
    }, 10000);
  }
  // ===== TELA DE PIX - IGUAL A PRIMEIRA ATIVAÇÃO =====
  function openPayScreen(inner, opts) {
    opts = opts || {};
    if (!opts.isTrust) {
      var priceBox = h('div', { class: 'lic-price' }, money(commerce.price) + '<small>POR MÊS · RENOVAÇÃO VIA PIX · CANCELE QUANDO QUISER</small>'); inner.appendChild(priceBox);
    } else {
      inner.appendChild(h('div', { class: 'lic-price' }, money(commerce.price) + '<small>POR MÊS · PAGUE O PIX E LIBERA NA HORA</small>'));
    }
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
      api('/api/lic/redeem', { body: JSON.stringify({ did: DID, key: k }) }).then(function (j) { success(j && j.state); }).catch(function (e) { showErr(e.message); keyBtn.disabled = false; keyBtn.textContent = 'ATIVAR'; });
    };
    keyRow.appendChild(keyInput); keyRow.appendChild(keyBtn);
    btnKey.onclick = function () { keyRow.style.display = keyRow.style.display === 'none' ? 'flex' : 'none'; if (keyRow.style.display !== 'none') keyInput.focus(); };
    api('/api/lic/pay', { body: JSON.stringify({ did: DID }) }).then(function (j) {
      currentPayId = j.payId;
      qrZone.innerHTML = '';
      var qr = h('div', { class: 'lic-qr' }); var img = h('img', { alt: 'Pix QR Code' }); img.src = 'data:image/png;base64,' + j.qrBase64; qr.appendChild(img); qrZone.appendChild(qr);
      if (j.demo) qrZone.appendChild(h('div', { class: 'lic-demo', style: 'margin:0 0 10px' }, 'PAGAMENTO SIMULADO (DEMONSTRAÇÃO)'));
      qrZone.appendChild(h('div', { class: 'lic-code' }, (j.copiaCola || '').replace(/</g, '&lt;')));
      var btnCopy = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'COPIAR CÓDIGO PIX (COPIA E COLA)');
      btnCopy.onclick = function () { copyText(j.copiaCola || '').then(function () { btnCopy.textContent = 'CÓDIGO COPIADO ✔'; setTimeout(function () { btnCopy.textContent = 'COPIAR CÓDIGO PIX (COPIA E COLA)'; }, 2200); }); };
      qrZone.appendChild(btnCopy); btnVerify.style.display = ''; card.appendChild(btnVerify); card.appendChild(btnKey); card.appendChild(keyRow); startPoll();
    }).catch(function (e) {
      qrZone.innerHTML = '<p class="lic-s">' + (e.message || 'Falha ao gerar o Pix.') + '</p>';
      var retry = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'GERAR NOVAMENTE'); retry.onclick = function () { overlayEl.classList.remove('on'); overlayEl = null; lockOpen(); }; qrZone.appendChild(retry);
    });
    var btnWpp2 = h('a', { class: 'lic-btn wpp', href: wppLink(), target: '_blank', rel: 'noopener' }, ''); btnWpp2.innerHTML = WPP_ICON + '<span>FALAR NO WHATSAPP</span>'; inner.appendChild(btnWpp2);
    if (opts.isTrust) {
      var btnUse = h('button', { class: 'lic-btn ghost', type: 'button' }, 'USAR MEUS 10 MIN AGORA - IR PRO SISTEMA');
      btnUse.onclick = function () {
        // Fecha a tela de Pix e deixa usar o sistema, mas o Pix volta em 1 min pra lembrar
        overlayEl.classList.remove('on'); document.body.style.overflow = ''; overlayEl = null;
        showTrustBanner();
        if (trustRemindTimer) clearTimeout(trustRemindTimer);
        trustRemindTimer = setTimeout(function () { if (trustActive()) openTrustActivation(); }, 60 * 1000);
      };
      inner.appendChild(btnUse);
      inner.appendChild(h('p', { class: 'lic-s', style: 'margin-top:10px' }, 'Se você sair sem pagar, o Pix vai aparecer de novo em 1 minuto pra te lembrar.'));
    } else {
      var canLeave = state && state.mode === 'trial';
      var btnExit = h('button', { class: 'lic-btn ghost', type: 'button' }, canLeave ? 'SAIR — VOLTAR AO SISTEMA' : 'SAIR');
      btnExit.onclick = function () { if (canLeave) { overlayEl.classList.remove('on'); document.body.style.overflow = ''; overlayEl = null; return; } window.close(); };
      inner.appendChild(btnExit);
    }
    inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA"));
  }
  function showErr(m) { var e = document.querySelector('#licOverlay .lic-err'); if (e) { e.textContent = m; e.style.display = 'block'; } }
  function copyText(t) { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(function () { return legacyCopy(t); }); return Promise.resolve(legacyCopy(t)); }
  function legacyCopy(t) { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); }
  function startPoll() { stopPoll(); pollTimer = setInterval(function () { checkPay(false); }, 5000); }
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function checkPay(manual) { if (!currentPayId) return; api('/api/lic/pay-status', { body: JSON.stringify({ payId: currentPayId, did: DID }) }).then(function (j) { if (j && j.paid && j.state) success(j.state); }).catch(function () {}); }
  function success(newState) {
    stopPoll(); if (newState) { state = newState; cacheWrite(state); }
    try { localStorage.removeItem(LS_TRUST); localStorage.removeItem(LS_TRUST_USED); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('negrets-lic', { detail: state })); } catch (e) {}
    if (overlayEl) { overlayEl.classList.remove('on'); overlayEl = null; }
    if (trustRemindTimer) clearTimeout(trustRemindTimer);
    document.body.style.overflow = ''; location.reload();
  }
  // Faixinha fininha quando ele já tá dentro do sistema usando os 10 min
  function showTrustBanner() {
    if ($('licTrustBanner')) return;
    var bar = h('div', { id: 'licTrustBanner' });
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:999997;background:#1a0e08;border-bottom:1px solid #d4af37;padding:10px 12px;display:flex;align-items:center;gap:8px;font-family:Jost,sans-serif;color:#efe8cf;font-size:12.5px;flex-wrap:wrap;';
    var txt = h('div', {}, '');
    txt.style.cssText = 'flex:1 1 100%;text-align:center;';
    txt.innerHTML = 'Acesso por confiança: restam <b style="color:#e7c94f">' + trustLeftMin() + ' min</b> — toque aqui pra ativar agora.';
    var btnPix = h('button', { type: 'button' }, 'PAGAR VIA PIX - ABRIR ATIVAÇÃO');
    btnPix.style.cssText = 'flex:1;background:linear-gradient(160deg,#e7c94f,#b8912a);border:0;border-radius:10px;padding:10px 8px;font-weight:700;font-size:12px;cursor:pointer;color:#080808;white-space:nowrap;';
    btnPix.onclick = function () { openTrustActivation(); };
    bar.appendChild(txt); bar.appendChild(btnPix);
    document.body.appendChild(bar); document.body.style.paddingTop = '86px';
    var check = setInterval(function () {
      var left = trustLeftMin();
      if (left > 0) { txt.innerHTML = 'Acesso por confiança: restam <b style="color:#e7c94f">' + left + ' min</b> — toque aqui pra ativar agora.'; return; }
      clearInterval(check); location.reload();
    }, 10000);
  }
  function init() {
    DID = didGet(); injectCss();
    sync().then(function () {
      if (!state) return;
      // Se tá bloqueado E já tem 10 min ativos, já abre a tela de ativação igual a primeira vez
      if (state.reason === 'blocked' && trustActive()) { openTrustActivation(); return; }
      if (state.reason === 'blocked' || state.reason === 'license_over' || (state.mode === 'trial' && state.trialOver)) { lockOpen(); }
    }).catch(function () {
      var cached = cacheRead();
      if (cached && cached.state) { state = cached.state; if (Date.now() - (cached.at || 0) < GRACE_MS) return; }
      lockOpen({ offline: true });
    });
    setInterval(function () { sync().catch(function () {}); }, 5 * 60 * 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
