/* ================================================================
   NEGRET'S — CAMADA DE LICENCIAMENTO v1.4
   - Trial 30 dias + Pix QR + Chave NEG-XXXX
   - Botão PAGUEI E NÃO LIBEROU abre modal de AJUDA
   - Modal pede: Nome, Email, ID Pix, Data/Hora e envia pro WhatsApp
   - Mensagem limpa, sem WhatsApp repetido no final
   ================================================================ */
(function () {
  'use strict';

  var LS_DID = 'negrets_did';
  var LS_LIC = 'negrets_lic_v1';
  var GRACE_MS = 72 * 3600 * 1000;
  var DID = null;

  // >>> TROQUE AQUI PELO SEU WHATSAPP COM DDD <<<
  var SUPPORT_ZAP = '5531982517147';

  var state = null;
  var commerce = { price: 147, trialDays: 30, mpMode: 'demo' };
  var overlayEl = null, bannerEl = null;
  var currentPayId = null, pollTimer = null, payPollTries = 0;
  var syncing = false;
  var helpEl = null;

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
        cnpj: brlDigits(loja.cnpj).slice(0, 14),
        email: String(loja.email || loja.mail || '').trim().slice(0, 100)
      };
    } catch (e) { return { name: '', zap: '', cnpj: '', email: '' }; }
  }

  function cacheRead() {
    try { return JSON.parse(localStorage.getItem(LS_LIC) || 'null'); } catch (e) { return null; }
  }
  function cacheWrite(st) {
    try { localStorage.setItem(LS_LIC, JSON.stringify({ state: st, at: Date.now() })); } catch (e) {}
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
      state = j.state;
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
      '.lic-btn.wa{background:#1faa53;background:linear-gradient(160deg,#25D366,#128C4B);color:#fff;}',
      '.lic-btn.wa svg{flex:0 0 auto}',
      '.lic-btn.wa:active{transform:scale(.97)}',
      '.lic-btn.sm{padding:10px 12px;font-size:12.5px}',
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
      '.lic-steps{display:flex;gap:6px;justify-content:center;margin-top:10px;flex-wrap:wrap}',
      '.lic-steps span{font-size:10px;color:#8f897a;border:1px solid #242218;border-radius:99px;padding:4px 9px;letter-spacing:.04em}',
      '#licHelp{position:fixed;inset:0;z-index:1000000;background:rgba(0,0,0,.7);display:none;align-items:flex-end;justify-content:center}',
      '#licHelp.on{display:flex}',
      '.lic-help-in{width:100%;max-width:520px;max-height:92vh;overflow-y:auto;background:#121212;border-radius:24px 24px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom,0px));animation:licIn .25s}',
      '.lic-help-top{display:flex;align-items:center;justify-content:space-between;gap:10px}',
      '.lic-help-top h2{font-family:Jost,sans-serif;font-size:19px;color:#fff;margin:0}',
      '.lic-help-x{background:#1e1e1e;border:0;color:#fff;width:30px;height:30px;border-radius:99px;font-size:16px;cursor:pointer}',
      '.lic-help-sub{color:#8f897a;font-size:13.5px;line-height:1.5;margin:10px 0 14px;font-family:Jost,sans-serif}',
      '.lic-help-row{display:flex;gap:12px;margin-bottom:12px;text-align:left}',
      '.lic-help-num{flex:0 0 26px;width:26px;height:26px;border-radius:99px;background:#123a2f;color:#2ecc71;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}',
      '.lic-help-row b{color:#ece7dc;font-size:13.5px;font-family:Jost,sans-serif}',
      '.lic-help-row span{color:#8f897a;font-size:13.5px;font-family:Jost,sans-serif}',
      '.lic-help-label{font-size:11px;letter-spacing:.12em;color:#8f897a;margin:14px 0 6px;font-family:Jost,sans-serif;font-weight:700}',
      '.lic-help-in input{width:100%;box-sizing:border-box;background:#0a0a0a;border:1px solid #242218;border-radius:14px;padding:13px 14px;color:#ece7dc;font-size:15px;outline:none;font-family:Jost,sans-serif}',
      '.lic-help-in input:focus{border-color:#a8842c}',
      '.lic-help-hint{font-size:11px;color:#8f897a;margin-top:5px;letter-spacing:.04em;font-family:Jost,sans-serif}',
      '.lic-help-send{width:100%;margin-top:18px;background:linear-gradient(160deg,#e7c94f,#b8912a);color:#080808;border:0;border-radius:14px;padding:14px;font-weight:700;font-size:15px;cursor:pointer;font-family:Jost,sans-serif}'
    ].join('');
    var st = document.createElement('style');
    st.id = 'licGateCss';
    st.textContent = css;
    document.head.appendChild(st);
  }

  var LOGO = '<svg class="lic-logo" width="58" height="58" viewBox="0 0 72 72">' +
    '<path d="M36 4 68 36 36 68 4 36Z" fill="#080808" stroke="#d4af37" stroke-width="3"/>' +
    '<path d="M36 16 56 36 36 56 16 36Z" fill="none" stroke="#d4af37" stroke-width="1.4"/>' +
    '<text x="36" y="48" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#d4af37" text-anchor="middle">N</text></svg>';  function openHelp() {
    if (helpEl) { helpEl.classList.add('on'); return; }
    var cfg = appCfg();
    var now = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var nowStr = pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());

    helpEl = h('div', { id: 'licHelp' });
    helpEl.innerHTML =
      '<div class="lic-help-in">' +
      '<div class="lic-help-top"><h2>Paguei e não ativou? Ajuda</h2><button class="lic-help-x" type="button">×</button></div>' +
      '<p class="lic-help-sub">Calma — quase sempre libera em 1 minuto. Tente nesta ordem:</p>' +
      '<div class="lic-help-row"><div class="lic-help-num">1</div><div><b>Espere 1 minuto com o app aberto:</b> <span>o Pix cai em segundos e a licença ativa sozinha, sem fechar nada.</span></div></div>' +
      '<div class="lic-help-row"><div class="lic-help-num">2</div><div><b>Feche e reabra o app.</b> <span>Ao abrir, o NEGRET’S confirma o pagamento do Pix e ativa.</span></div></div>' +
      '<div class="lic-help-row"><div class="lic-help-num">3</div><div><b>Restaurar compra</b> <span>— na tela da licença, toque em “JÁ PAGUEI — VERIFICAR AGORA”: o app procura o Pix pendente deste aparelho.</span></div></div>' +
      '<div class="lic-help-row"><div class="lic-help-num">4</div><div><b>Recebeu um código?</b> <span>Toque em “TENHO UMA CHAVE DE ATIVAÇÃO” e digite no formato NEG-XXXX-XXXX-XXXX.</span></div></div>' +
      '<div class="lic-help-label">NADA RESOLVIDO? FALE COM O SUPORTE</div>' +
      '<div class="lic-help-label">NOME COMPLETO</div><input id="licHName" placeholder="Seu nome completo" autocomplete="name">' +
      '<div class="lic-help-label">E-MAIL</div><input id="licHEmail" placeholder="seu@email.com" type="email" autocomplete="email">' +
      '<div class="lic-help-label">ID DA TRANSAÇÃO PIX OU COMPROVANTE</div><input id="licHPix" placeholder="Ex: 187666293853">' +
      '<div class="lic-help-hint">OPCIONAL — É O NÚMERO QUE APARECE NO COMPROVANTE DO PIX</div>' +
      '<div class="lic-help-label">DATA/HORA DO PAGAMENTO</div><input id="licHDate" placeholder="13/11/2026 20:35">' +
      '<button class="lic-help-send" type="button">🟢 Enviar pro WhatsApp</button>' +
      '</div>';
    document.body.appendChild(helpEl);
    helpEl.classList.add('on');

    var nameI = $('licHName'), emailI = $('licHEmail'), pixI = $('licHPix'), dateI = $('licHDate');
    if (nameI) nameI.value = cfg.name || '';
    if (emailI) emailI.value = cfg.email || '';
    if (dateI) dateI.value = nowStr;
    if (pixI) pixI.value = '';

    helpEl.querySelector('.lic-help-x').onclick = function () { helpEl.classList.remove('on'); };
    helpEl.onclick = function (e) { if (e.target === helpEl) helpEl.classList.remove('on'); };
    helpEl.querySelector('.lic-help-send').onclick = function () {
      var nome = (nameI.value || '').trim();
      var email = (emailI.value || '').trim();
      var pixId = (pixI.value || '').trim();
      var data = (dateI.value || '').trim();
      if (!nome) { alert('Preencha seu nome completo'); nameI.focus(); return; }
      if (!email) { alert('Preencha seu e-mail'); emailI.focus(); return; }
      var zap = SUPPORT_ZAP;
      try { var c2 = appCfg(); if (c2.zap) zap = c2.zap; } catch (e) {}
      var msg = 'Olá! Paguei o Pix e não liberou.\n\n' +
        'Nome: ' + nome + '\n' +
        'Email: ' + email + '\n' +
        'ID Pix / Comprovante: ' + (pixId || '-') + '\n' +
        'Data/Hora: ' + (data || '-') + '\n' +
        'Código do pagamento: ' + (currentPayId || 'sem código') + '\n' +
        'Aparelho: ' + (DID || '-');
      window.open('https://wa.me/' + zap + '?text=' + encodeURIComponent(msg), '_blank');
      helpEl.classList.remove('on');
    };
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
      title = 'ACESSO SUSPENSO';
      sub = 'Esta licença foi suspensa pelo administrador do sistema.<br>Fale com o suporte NEGRET\u2019S para regularizar.';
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

    if (state && state.reason === 'blocked') {
      var zapMsg = 'Olá! Minha licença foi suspensa e preciso regularizar.\n\nAparelho: ' + (DID || '-');
      var zapBtn = h('a', { class: 'lic-btn wa', href: 'https://wa.me/' + SUPPORT_ZAP + '?text=' + encodeURIComponent(zapMsg), target: '_blank', rel: 'noopener noreferrer' }, '');
      zapBtn.style.textDecoration = 'none';
      zapBtn.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" fill="#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg> FALAR COM O SUPORTE NO WHATSAPP';
      inner.appendChild(zapBtn);
      var tryBtn = h('button', { class: 'lic-btn ghost', type: 'button' }, 'TENTAR NOVAMENTE');
      tryBtn.onclick = function () { location.reload(); };
      inner.appendChild(tryBtn);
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
    var btnSup = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'PAGUEI E NÃO LIBEROU — FALAR COM SUPORTE');
    btnSup.onclick = function () { openHelp(); };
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
      card.appendChild(btnSup);
      card.appendChild(btnKey);
      card.appendChild(keyRow);
      startPoll();
    }).catch(function (e) {
      qrZone.innerHTML = '<p class="lic-s">' + (e.message || 'Falha ao gerar o Pix.') + '</p>';
      var retry = h('button', { class: 'lic-btn ghost sm', type: 'button' }, 'GERAR NOVAMENTE');
      retry.onclick = function () { overlayEl.classList.remove('on'); overlayEl = null; lockOpen(); };
      qrZone.appendChild(retry);
    });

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
    try { return sessionStorage.getItem('negrets_lic_banner') === '1'; } catch (e) { return false; }
  }
  function bannerDismiss() {
    try { sessionStorage.setItem('negrets_lic_banner', '1'); } catch (e) {}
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
      (urgent ? '' : '<button type="button" class="bx" id="licBanX" aria-label="Fechar">×</button>');
    document.body.appendChild(bannerEl);
    bannerEl.style.display = 'flex';
    var act = $('licBanAct');
    if (act) act.onclick = function () { lockOpen(); };
    var x = $('licBanX');
    if (x) x.onclick = bannerDismiss;
  }

  function apply(st, opts) {
    state = st || state;
    var s = state;
    if (!s) return;
    if (s.mode === 'licensed' || s.mode === 'trial') {
      if (overlayEl) { overlayEl.classList.remove('on'); document.body.style.overflow = ''; }
      if (s.mode === 'trial' && typeof s.daysLeft === 'number' && s.daysLeft >= 0) {
        if (!(bannerDismissed() && s.daysLeft > 5)) bannerShow(s.daysLeft);
      } else if (bannerEl) bannerEl.style.display = 'none';
    } else {
      if (bannerEl) bannerEl.style.display = 'none';
      lockOpen(opts);
    }
  }

  function boot() {
    DID = didGet();
    injectCss();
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
      } else {
      }
    });

    setInterval(function () { sync().then(function () { apply(state); }).catch(function () {}); }, 6 * 3600 * 1000);
    window.addEventListener('online', function () {
      sync().then(function () { apply(state); }).catch(function () {});
    });
    var lastVis = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var now = Date.now();
      if (now - lastVis < 30 * 60 * 1000) return;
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
