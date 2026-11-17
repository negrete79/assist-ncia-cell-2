/* ================================================================
   NEGRET'S — CAMADA DE LICENCIAMENTO v2.2
   Base = v1.7 que já estava funcionando perfeitamente.
   O QUE MUDOU:
   - SELO MODERNO: [✓ verde moderno] ATIVO. Sem VITALÍCIA, sem plano, sem data.
     Pausado = ⏸️ PAUSADO.
   - CORREÇÃO IMPORTANTE v2.2: NEGRETS_SELO agora devolve icon: '✓'
     e NÃO devolve SVG em texto, por isso não aparece mais aquele
     código <svg... no Configurações.
   - TELA DE DESATIVADO igual ao print.
   - NADA da lógica foi alterada: trial, Pix, chave, offline, sync, PWA.
   ================================================================ */
(function () {
  'use strict';

  var LS_DID = 'negrets_did';
  var LS_LIC = 'negrets_lic_v1';
  var LS_TRUST = 'negrets_trust_until';
  var LS_TRUST_USED = 'negrets_trust_used';
  var TRUST_MS = 10 * 60 * 1000;
  var GRACE_MS = 72 * 3600 * 1000;
  var DID = null;

  var state = null;
  var commerce = { price: 29.90, trialDays: 30, mpMode: 'demo' };
  var overlayEl = null, bannerEl = null, activeEl = null, pwaOvEl = null;
  var pwaEvt = null;
  var syncedOnce = false;
  var currentPayId = null, pollTimer = null, payPollTries = 0;
  var syncing = false;
  var trustRemindTimer = null;

  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function money(v) { return 'R$ ' + (+v || 0).toFixed(2).replace('.', ','); }
  function fmtDate(iso) { try { return new Date(iso).toLocaleDateString('pt-BR'); } catch (e) { return '—'; } }
  function brlDigits(s) { return String(s || '').replace(/\D/g, ''); }

  /* ✅ MODERNO - só usado dentro do lic-gate, com innerHTML */
  function checkModerno() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" style="flex:0 0 auto;vertical-align:middle;filter:drop-shadow(0 1px 3px rgba(0,0,0,.4))"><defs><linearGradient id="negCheckG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset="1" stop-color="#059669"/></linearGradient></defs><circle cx="12" cy="12" r="11" fill="url(#negCheckG)"/><circle cx="12" cy="12" r="11" fill="none" stroke="#a7f3d0" stroke-width="1" opacity=".7"/><path d="M7.2 12.3l3.1 3.1 6.5-7.2" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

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
      return {
        name: String(loja.nome || '').trim().slice(0, 80),
        zap: brlDigits(loja.zap).slice(0, 15),
        cnpj: brlDigits(loja.cnpj).slice(0, 14)
      };
    } catch (e) { return { name: '', zap: '', cnpj: '' }; }
  }

  function cacheRead() { try { return JSON.parse(localStorage.getItem(LS_LIC) || 'null'); } catch (e) { return null; } }
  function cacheWrite(st) { try { localStorage.setItem(LS_LIC, JSON.stringify({ state: st, at: Date.now() })); } catch (e) {} }

  function trustActive() { try { var u = parseInt(localStorage.getItem(LS_TRUST) || '0', 10); return !!(u && Date.now() < u); } catch (e) { return false; } }
  function trustLeftMin() { try { var u = parseInt(localStorage.getItem(LS_TRUST) || '0', 10); if (!u) return 0; return Math.max(0, Math.ceil((u - Date.now()) / 60000)); } catch (e) { return 0; } }
  function trustJaUsou() { try { return localStorage.getItem(LS_TRUST_USED) === '1'; } catch (e) { return false; } }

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
      state = j.state;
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
      '.lic-t{font-family:Cinzel,Georgia,serif;font-size:19px;letter-spacing:.18em;color:#d4af37;margin:0 0 14px;line-height:1.35}',
      '.lic-s{font-family:Jost,"Segoe UI",sans-serif;color:#9a958a;font-size:14.5px;line-height:1.7;margin:0 auto 4px;max-width:340px}',
      '.lic-price{font-family:Cinzel,Georgia,serif;color:#ece7dc;font-size:25px;font-weight:700;margin:12px 0 2px}',
      '.lic-price small{display:block;font-family:Jost,sans-serif;font-size:11px;letter-spacing:.2em;color:#8f897a;font-weight:400;margin-top:3px}',
      '.lic-card{background:#121212;border:1px solid #1e1e1e;border-radius:16px;padding:16px;margin-top:14px}',
      '.lic-qr{background:#fff;border-radius:14px;padding:12px;display:inline-block;margin-bottom:12px}',
      '.lic-qr img{display:block;width:218px;height:218px;image-rendering:pixelated}',
      '.lic-code{background:#0a0a0a;border:1px dashed #2c2718;border-radius:12px;padding:9px 11px;font-size:10.5px;',
      'word-break:break-all;color:#b6b0a0;line-height:1.45;max-height:92px;overflow-y:auto;font-family:monospace;text-align:left}',
      '.lic-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;',
      'background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;border-radius:13px;padding:14px 16px;',
      'font-weight:700;font-size:14px;letter-spacing:.08em;font-family:Jost,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}',
      '.lic-btn:active{transform:scale(.97)}',
      '.lic-btn.ghost{background:none;border:1px solid #2e2a1f;color:#d4af37}',
      '.lic-btn.sm{padding:10px 12px;font-size:12.5px}',
      '.lic-btn.wpp{background:#25D366 !important;color:#000 !important}',
      '.lic-demo{display:inline-block;font-size:10px;letter-spacing:.14em;color:#e8a44c;border:1px solid rgba(232,164,76,.5);',
      'background:rgba(232,164,76,.08);border-radius:99px;padding:4px 10px;margin-bottom:10px}',
      '.lic-err{background:rgba(224,112,112,.1);border:1px solid rgba(224,112,112,.4);color:#ffb3b3;border-radius:12px;',
      'padding:9px 12px;font-size:12.5px;margin-top:10px;display:none;text-align:center}',
      '.lic-foot{color:#5d594e;font-size:10px;letter-spacing:.16em;margin-top:16px;font-family:Jost,sans-serif}',
      '.lic-spin{width:32px;height:32px;border:3px solid #26241d;border-top-color:#d4af37;border-radius:99px;',
      'animation:licSp 1s linear infinite;margin:26px auto}',
      '@keyframes licSp{to{transform:rotate(360deg)}}',
      '.lic-keyrow{display:flex;gap:8px;margin-top:10px}',
      '.lic-keyrow input{flex:1;min-width:0;background:#0d0d0d;border:1px solid #242218;border-radius:12px;padding:11px 13px;',
      'color:#ece7dc;font-family:Jost,sans-serif;font-size:14px;outline:none;text-transform:uppercase}',
      '.lic-keyrow input:focus{border-color:#a8842c}',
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
      '.lic-steps span{font-size:10px;color:#8f897a;border:1px solid #242218;border-radius:99px;padding:4px 9px;letter-spacing:.04em}',
      '.lic-info{background:#131313;border:1px solid #2a2a2a;border-radius:16px;padding:16px;margin-top:18px;text-align:left}',
      '.lic-info b{display:block;font-size:10.5px;letter-spacing:.18em;color:#8f897a;font-family:Jost,sans-serif;margin-top:12px}',
      '.lic-info b:first-child{margin-top:0}',
      '.lic-info span{display:block;font-size:14.5px;color:#ece7dc;font-family:Jost,sans-serif;word-break:break-all;margin-top:3px}',
      '.lic-info .did{font-family:monospace;font-size:13.5px}',
      '.lic-info .status-line{display:flex;align-items:center;gap:8px}',
      '.lic-seal-line{display:inline-flex;align-items:center;gap:8px;justify-content:center;background:linear-gradient(180deg,rgba(52,211,153,.18),rgba(5,150,105,.12));border:1px solid rgba(52,211,153,.55);color:#a7f3d0;border-radius:99px;padding:7px 14px;font-size:12.5px;font-weight:800;letter-spacing:.08em;font-family:Jost,sans-serif;margin-bottom:12px;box-shadow:0 2px 12px rgba(5,150,105,.25)}',
      '.lic-seal-line.paused{background:rgba(232,164,76,.1);border-color:rgba(232,164,76,.5);color:#f5c07a;box-shadow:none}',
      '.lic-trust-top{background:#1a0e08;border:1px solid #d4af37;border-radius:14px;padding:11px 12px;margin-bottom:12px}',
      '.lic-trust-top b{color:#e7c94f;font-size:14px;letter-spacing:.06em}',
      '.lic-trust-top p{color:#efe8cf;font-size:12.5px;margin:5px 0 0;line-height:1.5}',
      '.selo-check{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:linear-gradient(135deg,#34d399,#059669);color:#fff;font-size:12px;font-weight:900;line-height:1;box-shadow:0 1px 4px rgba(0,0,0,.4)}'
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
  var WPP_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="#000"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';

  function wppLink() {
    var cfg = appCfg();
    var msg = 'Olá! Meu acesso está pausado, pode me ajudar a regularizar?\n\nLoja: ' + (cfg.name || '-') + '\nCódigo do aparelho: ' + DID + '\nStatus: PAUSADO';
    return 'https://wa.me/5531982517147?text=' + encodeURIComponent(msg);
  }
  function infoBox() {
    var cfg = appCfg();
    var isPaused = !!(state && (state.reason === 'blocked' || state.reason === 'license_over'));
    var box = h('div', { class: 'lic-info' });
    box.innerHTML = '<b>SUA LOJA</b><span>' + (cfg.name ? cfg.name.replace(/</g, '&lt;') : '—') + '</span>' +
      '<b>CÓDIGO DO APARELHO</b><span class="did">' + DID + '</span>' +
      '<b>STATUS</b><span class="status-line">' + (isPaused ? '⏸️ PAUSADO' : checkModerno() + '<span style="margin-top:0">ATIVO</span>') + '</span>' +
      '<b>PLANO</b><span>' + money(commerce.price) + ' / MÊS</span>';
    return box;
  }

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
      title = 'SEU ACESSO ESTÁ<br>PAUSADO';
      sub = 'Olá! Tudo bem?<br>Seu acesso está pausado no momento. Pode ter sido só um esquecimento ou um imprevisto, e tá tudo bem.<br><br>Queremos continuar com você usando o NEGRET\'S normalmente.<br>Seus dados estão todos salvos.';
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
    var sealLine = h('div', { class: 'lic-seal-line' + ((state && state.reason === 'blocked') ? ' paused' : '') });
    sealLine.innerHTML = (state && state.reason === 'blocked') ? '⏸️ PAUSADO' : checkModerno() + 'ATIVO';
    inner.innerHTML = LOGO +
      '<h1 class="lic-t">' + title + '</h1>' +
      '<p class="lic-s">' + sub + '</p>';
    overlayEl.innerHTML = '';
    overlayEl.appendChild(inner);
    inner.insertBefore(sealLine, inner.children[1]);

    if (state && state.reason === 'blocked') {
      inner.appendChild(infoBox());
      var btnWpp = h('a', { class: 'lic-btn wpp', href: wppLink(), target: '_blank', rel: 'noopener' }, '');
      btnWpp.innerHTML = WPP_ICON + '<span>FALAR NO WHATSAPP</span>';
      inner.appendChild(btnWpp);
      if (!trustJaUsou()) {
        var btnTrust = h('button', { class: 'lic-btn', type: 'button' }, 'LIBERAR 10 MIN POR CONFIANÇA');
        btnTrust.onclick = function () {
          try { localStorage.setItem(LS_TRUST, String(Date.now() + TRUST_MS)); localStorage.setItem(LS_TRUST_USED, '1'); } catch (e) {}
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

    var btnVerify = null, btnKey = null, keyRow = null;
    btnVerify = h('button', { class: 'lic-btn', type: 'button', style: 'display:none' }, 'JÁ PAGUEI — VERIFICAR AGORA');
    btnVerify.onclick = function () { checkPay(true); };
    btnKey = h('button', { class: 'lic-btn ghost', type: 'button' }, 'TENHO UMA CHAVE DE ATIVAÇÃO');
    keyRow = h('div', { class: 'lic-keyrow', style: 'display:none' });
    var keyInput = h('input', { placeholder: 'NEG-XXXX-XXXX-XXXX', autocomplete: 'off', spellcheck: 'false' });
    var keyBtn = h('button', { class: 'lic-btn sm ghost', type: 'button', style: 'margin-top:0;width:auto' }, 'ATIVAR');
    keyBtn.onclick = function () {
      var k = keyInput.value.trim().toUpperCase();
      if (!k) return;
      keyBtn.disabled = true; keyBtn.textContent = '...';
      api('/api/lic/redeem', { body: JSON.stringify({ did: DID, key: k }) })
        .then(function (j) { success(j && j.state); })
        .catch(function (e) { showErr(e.message); keyBtn.disabled = false; keyBtn.textContent = 'ATIVAR'; });
    };
    keyRow.appendChild(keyInput); keyRow.appendChild(keyBtn);
    btnKey.onclick = function () {
      keyRow.style.display = keyRow.style.display === 'none' ? 'flex' : 'none';
      if (keyRow.style.display !== 'none') keyInput.focus();
    };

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
      card.appendChild(btnKey);
      card.appendChild(keyRow);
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
          '<p class="lic-s">O sistema permanece bloqueado até a ativação — seus dados ficam salvos neste aparelho.<br>Volte quando quiser para pagar ou digitar uma chave.</p>';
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
    var iv = setInterval(function () {
      var left = trustLeftMin();
      var b = top.querySelector('b');
      if (b) b.textContent = 'VOCÊ TEM ' + left + ' MIN POR CONFIANÇA';
      if (left <= 0) { clearInterval(iv); location.reload(); }
    }, 10000);
  }
  function openPayScreen(inner, opts) {
    opts = opts || {};
    inner.appendChild(h('div', { class: 'lic-price' }, money(commerce.price) + '<small>POR MÊS · PAGUE O PIX E LIBERA NA HORA</small>'));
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
      currentPayId = j.payId; payPollTries = 0; qrZone.innerHTML = '';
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
        overlayEl.classList.remove('on'); document.body.style.overflow = ''; overlayEl = null;
        showTrustBanner();
        if (trustRemindTimer) clearTimeout(trustRemindTimer);
        trustRemindTimer = setTimeout(function () { if (trustActive()) openTrustActivation(); }, 60 * 1000);
      };
      inner.appendChild(btnUse);
      inner.appendChild(h('p', { class: 'lic-s', style: 'margin-top:10px' }, 'Se você sair sem pagar, o Pix vai aparecer de novo em 1 minuto pra te lembrar.'));
    }
    inner.appendChild(h('div', { class: 'lic-foot' }, "NEGRET'S · LICENCIADORA"));
  }
  function showTrustBanner() {
    if ($('licTrustBanner')) return;
    var bar = h('div', { id: 'licTrustBanner' });
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#d4af37;color:#000;padding:12px 12px 10px;display:block;font-family:Jost,sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.6);';
    bar.innerHTML = '<div style="text-align:center;font-size:13px;font-weight:700;line-height:1.4">⚠️ ATIVE AGORA - RESTAM <span id="licTrustMin">' + trustLeftMin() + '</span> MIN POR CONFIANÇA</div><div style="text-align:center;font-size:11.5px;margin-top:2px">Seu acesso vai pausar de novo. Toque no botão dourado abaixo.</div>';
    document.body.appendChild(bar);
    var fl = h('button', { id: 'licTrustFloat', type: 'button' }, 'PAGAR AGORA - ABRIR PIX');
    fl.style.cssText = 'position:fixed;left:12px;right:12px;bottom:88px;z-index:2147483647;background:linear-gradient(160deg,#e7c94f,#b8912a);color:#000;border:2px solid #fff;border-radius:14px;padding:15px 10px;font-weight:800;font-size:14px;letter-spacing:.05em;box-shadow:0 8px 30px rgba(0,0,0,.7);cursor:pointer;';
    fl.onclick = function () { openTrustActivation(); };
    document.body.appendChild(fl);
    document.body.style.paddingTop = '58px';
    var check = setInterval(function () {
      var left = trustLeftMin();
      var el = $('licTrustMin'); if (el) el.textContent = left;
      if (left > 0) return;
      clearInterval(check); location.reload();
    }, 5000);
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
    state = st || { mode: 'licensed' };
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

  /* ---------------- SELO v2.2 - CORRETO ---------------- */
  window.NEGRETS_LICENSE = function () {
    return syncedOnce && state ? JSON.parse(JSON.stringify(state)) : null;
  };
  window.NEGRETS_SELO = function () {
    if (!syncedOnce || !state) return null;
    if (state.mode === 'trial') {
      return { key: 'ativo', icon: '✓', label: 'ATIVO', txt: 'ATIVO', clientOk: false };
    }
    if (state.mode !== 'licensed') return null;
    return { key: 'ativo', icon: '✓', label: 'ATIVO', txt: 'ATIVO', clientOk: true };
  };

  function activeHide() { if (activeEl) activeEl.style.display = 'none'; }
  function activeShow(s) {
    try { localStorage.removeItem('negrets_st_badge_at'); } catch (e) {}
    if (activeEl) activeHide();
  }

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
      if (s.reason === 'blocked' && trustActive()) { openTrustActivation(); return; }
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

    var cached = cacheRead();
    var cacheFresh = cached && (Date.now() - cached.at) < GRACE_MS;

    sync().then(function () {
      apply(state);
    }).catch(function () {
      if (cached && cached.state) {
        if (cached.state.mode === 'locked' || !cacheFresh) {
          state = cached.state;
          lockOpen({ offline: true });
        }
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
  ready(boot);
})();
