/* ============================================================
   NEGRET'S — lic-gate.js
   Camada de licenciamento injetada no <head>. Não altera a lógica do app:
   apenas (1) valida a licença, (2) mostra o selo e (3) cobre a tela quando vencida.
   Trial de 30 dias por aparelho (DID) + WhatsApp do dono, validação no servidor
   (anti-reset), tolerância offline de 72h, bloqueio "ACESSO SUSPENSO" com Pix.
   ============================================================ */
(function(){
  'use strict';
  const KEY='negrets_lic', KEY_DID='negrets_did', TRIAL_DIAS=30, TOL_OFF=72*3600*1000, SYNC_MS=5*60*1000;
  const PLANOS={ '30':{n:'30 dias',dias:30,valor:39.9}, '60':{n:'60 dias',dias:60,valor:69.9}, '90':{n:'90 dias',dias:90,valor:99.9}, 'mensal':{n:'Mensal',dias:30,valor:34.9}, '365':{n:'1 ano',dias:365,valor:349}, 'vitalicio':{n:'Vitalício',dias:36500,valor:890} };
  let cfg={}, estado=null, timer=null, didCache=null, bloqueado=false, planoSel='30', onlineOk=false;

  /* ---------- DID: fingerprint do aparelho + cópias locais (reset do localStorage não renova) ---------- */
  function fp(){
    const c=document.createElement('canvas');let cv='';
    try{const x=c.getContext('2d');x.font='16px Arial';x.fillText('NEGRETS·'+(navigator.language||''),2,16);cv=c.toDataURL().slice(-64);}catch(e){}
    return [navigator.userAgent,navigator.language,screen.width,screen.height,screen.colorDepth,new Date().getTimezoneOffset(),navigator.hardwareConcurrency,navigator.deviceMemory||'',navigator.platform||'',cv].join('|');
  }
  function hash(s){let h1=0x811c9dc5,h2=0x01000193;for(let i=0;i<s.length;i++){const ch=s.charCodeAt(i);h1^=ch;h1=Math.imul(h1,0x01000193)>>>0;h2=(Math.imul(h2^ch,2654435761))>>>0;}return ('did'+h1.toString(16)+h2.toString(16)).slice(0,28);}
  function idbGet(k){return new Promise(r=>{try{const q=indexedDB.open('negrets_lic',1);q.onsuccess=()=>{const db=q.result;const t=db.transaction('kv','readonly').objectStore('kv').get(k);t.onsuccess=()=>{r(t.result||null);db.close();};t.onerror=()=>{r(null);db.close();};};q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onerror=()=>r(null);}catch(e){r(null);}});}
  function idbSet(k,v){return new Promise(r=>{try{const q=indexedDB.open('negrets_lic',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{const db=q.result;const t=db.transaction('kv','readwrite').objectStore('kv').put(v,k);t.onsuccess=()=>{db.close();r(true);};t.onerror=()=>{db.close();r(false);};};q.onerror=()=>r(false);}catch(e){r(false);}});}
  async function did(){
    if(didCache)return didCache;
    let d=null;try{d=localStorage.getItem(KEY_DID)||null;}catch(e){}
    if(!d)d=await idbGet('did');
    if(!d){try{const m=document.cookie.match(/negrets_did=([^;]+)/);if(m)d=decodeURIComponent(m[1]);}catch(e){}}
    if(!d){d=hash(fp());try{localStorage.setItem(KEY_DID,d);}catch(e){}await idbSet('did',d);try{document.cookie='negrets_did='+d+';max-age=31536000;path=/';}catch(e){}}
    didCache=d;return d;
  }

  /* ---------- estado local ---------- */
  function carregar(){try{estado=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){estado=null;}return estado;}
  function salvar(){try{localStorage.setItem(KEY,JSON.stringify(estado));}catch(e){}}
  function dbConfig(){try{const db=JSON.parse(localStorage.getItem('negrets_v6')||'null');return (db&&db.config)||{};}catch(e){return {};}}
  const diasRestantes=()=>Math.ceil((estado.expira-Date.now())/86400000);
  function ativoAgora(){
    if(!estado)return false;
    if(Date.now()<=estado.expira)return true; // dentro do período pago/trial
    return false;
  }
  function trialTexto(){if(!estado)return '';return ativoAgora()?(estado.plano==='trial'?'Trial: '+diasRestantes()+' dia(s) restantes · vence em '+new Date(estado.expira).toLocaleDateString('pt-BR'):'Sistema ativo até '+new Date(estado.expira).toLocaleDateString('pt-BR')):'Acesso expirado em '+new Date(estado.expira).toLocaleDateString('pt-BR');}

  /* ---------- sincronização com o servidor ---------- */
  async function sincronizar(forcar){
    const d=await did();const c=dbConfig();
    const url='/api/lic?did='+encodeURIComponent(d)+'&zap='+encodeURIComponent(c.loja&&c.loja.zap||'')+'&loja='+encodeURIComponent(c.loja&&c.loja.nome||'');
    try{
      const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),8000);
      const r=await fetch(url,{signal:ctl.signal,cache:'no-store'});clearTimeout(t);
      if(!r.ok)throw new Error('HTTP '+r.status);
      const j=await r.json();
      if(j&&j.ok){estado={ativo:!!j.ativo,expira:+j.expira,inicio:+j.inicio||Date.now(),plano:j.plano||'trial',licCode:j.licCode||'',trialAte:+j.trialAte||0,ultimoSync:Date.now(),online:true};salvar();}
      return true;
    }catch(e){
      // offline: tolerância de 72h com o último estado válido
      if(estado&&estado.online){estado.online=false;}
      return false;
    }
  }
  function tolerante(){
    if(!estado)return false;
    if(estado.ultimoSync&&Date.now()-estado.ultimoSync>TOL_OFF)return false; // mais de 72h sem validar
    return Date.now()<=estado.expira;
  }  async function ciclar(forcar){
    const online=await sincronizar(forcar);
    if(!online&&!carregar()){ // primeira execução sem internet: inicia trial local até validar
      estado={ativo:true,expira:Date.now()+TRIAL_DIAS*86400000,inicio:Date.now(),plano:'trial',licCode:'',ultimoSync:0,online:false};salvar();
    }
    const ok=online?ativoAgora():tolerante();
    if(ok)liberar();else bloquear();
    selo();
  }

  /* ---------- UI ---------- */
  function selo(){
    const el=cfg.selo&&cfg.selo();if(!el)return;
    const ok=bloqueado?false:(estado?ativoAgora()||tolerante():false);
    el.style.display='inline-flex';
    if(ok){el.className='selo'+(estado&&estado.plano==='trial'?' trial':'');el.textContent='SISTEMA ATIVO ✅'+(estado&&estado.plano==='trial'?' · '+diasRestantes()+'d':'');el.title=trialTexto();}
    else{el.className='selo off';el.textContent='ACESSO SUSPENSO';}
  }
  function waSuporte(){
    const c=dbConfig();const zap=cfg.zapSuporte?cfg.zapSuporte():'';const n=String(zap||'').replace(/\D/g,'');
    const msg='Suporte NEGRET\'S — Loja: '+((c.loja&&c.loja.nome)||'—')+' | Código de licença: '+((estado&&estado.licCode)||'—')+' | DID: '+(didCache||'—');
    return n?('https://wa.me/'+(n.length===10||n.length===11?'55'+n:n)+'?text='+encodeURIComponent(msg)):null;
  }
  function el(html){const d=document.createElement('div');d.innerHTML=html.trim();return d.firstChild;}
  function bloquear(){
    if(bloqueado)return;bloqueado=true;
    const box=el(`<div id="licBloq" style="position:fixed;inset:0;z-index:9999;background:rgba(8,10,14,.96);color:#eef2f8;display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto;font-family:Barlow,'Segoe UI',Arial,sans-serif">
      <div style="width:100%;max-width:420px;background:#12141a;border:1px solid #26303f;border-radius:20px;padding:24px 20px;text-align:center">
        <div style="font-size:36px">🔒</div>
        <div style="font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif;font-weight:700;font-size:26px;letter-spacing:.16em;margin:6px 0 4px">ACESSO SUSPENSO</div>
        <p style="color:#8ea0b5;font-size:14px;margin:0 0 12px">Sua licença venceu em <b style="color:var(--warn,#ffc857)">${estado?new Date(estado.expira).toLocaleDateString('pt-BR'):'—'}</b>. Renove para continuar usando o sistema — os dados da loja continuam salvos neste aparelho.</p>
        <div class="lg-planos" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px">${Object.keys(PLANOS).map(p=>`<button data-plano="${p}" style="border:1px solid #26303f;background:${p===planoSel?'rgba(61,139,255,.18)':'#0d0f14'};color:#eef2f8;border-radius:10px;padding:8px 4px;cursor:pointer;font:inherit;font-weight:700;font-size:12px">${PLANOS[p].n}<br><span style="color:#8ea0b5;font-weight:400">R$ ${PLANOS[p].valor.toFixed(2).replace('.',',')}</span></button>`).join('')}</div>
        <div id="licQr" style="min-height:120px;display:flex;flex-direction:column;align-items:center;gap:6px"><span style="color:#8ea0b5;font-size:13px">Gerando QR Pix…</span></div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
          <button id="licCopiar" style="border:1px solid #26303f;background:#0d0f14;color:#eef2f8;border-radius:12px;padding:11px;font:inherit;font-weight:700;letter-spacing:.08em;cursor:pointer">COPIAR CÓDIGO PIX</button>
          <button id="licVerificar" style="border:0;background:linear-gradient(135deg,#3d8bff,#2f6fd8);color:#fff;border-radius:12px;padding:12px;font:inherit;font-weight:700;letter-spacing:.08em;cursor:pointer">JÁ PAGUEI — VERIFICAR</button>
          <button id="licZap" style="border:1px solid #26303f;background:transparent;color:#6fd3a6;border-radius:12px;padding:11px;font:inherit;font-weight:700;letter-spacing:.08em;cursor:pointer">SUPORTE WHATSAPP</button>
          <button id="licSair" style="border:0;background:transparent;color:#8ea0b5;padding:8px;font:inherit;font-weight:700;letter-spacing:.08em;cursor:pointer">SAIR</button>
        </div>
        <div style="color:#8ea0b5;font-size:11px;margin-top:10px">DID: <span class="mono" style="word-break:break-all">${didCache||'—'}</span></div>
      </div></div>`);
    document.body.appendChild(box);
    box.querySelectorAll('[data-plano]').forEach(b=>b.onclick=()=>{planoSel=b.dataset.plano;box.querySelectorAll('[data-plano]').forEach(x=>{x.style.background=x===b?'rgba(61,139,255,.18)':'#0d0f14';});pix();});
    box.querySelector('#licVerificar').onclick=async()=>{box.querySelector('#licVerificar').textContent='VERIFICANDO…';await ciclar(true);if(bloqueado){const b2=document.getElementById('licVerificar');if(b2){b2.textContent='JÁ PAGUEI — VERIFICAR';b2.parentNode.insertAdjacentHTML('beforeend','<div style="color:#ff6b6b;font-size:12px;margin-top:6px">Pagamento ainda não confirmado. Aguarde a compensação do Pix e tente de novo.</div>');}}};
    box.querySelector('#licCopiar').onclick=()=>{const t=box.querySelector('#licCopia');if(t){navigator.clipboard?.writeText(t.textContent).then(()=>{box.querySelector('#licCopiar').textContent='COPIADO ✔';setTimeout(()=>box.querySelector('#licCopiar').textContent='COPIAR CÓDIGO PIX',1500);});}};
    box.querySelector('#licZap').onclick=()=>{const u=waSuporte();if(u)window.open(u,'_blank');else alert('Número do suporte não configurado (Cadastros → Licença).');};
    box.querySelector('#licSair').onclick=()=>{if(cfg.sair)cfg.sair();};
    pix();
  }
  function liberar(){bloqueado=false;const b=document.getElementById('licBloq');if(b)b.remove();}
  async function pix(){
    const q=document.getElementById('licQr');if(!q)return;q.innerHTML='<span style="color:#8ea0b5;font-size:13px">Gerando QR Pix…</span>';
    try{
      const r=await fetch('/api/pix?did='+encodeURIComponent(didCache||await did())+'&plano='+encodeURIComponent(planoSel),{cache:'no-store'});
      const j=await r.json();
      if(!j||!j.ok)throw new Error((j&&j.erro)||'HTTP '+r.status);
      q.innerHTML=(j.qr_base64?`<img alt="QR Pix" style="width:200px;height:200px;background:#fff;padding:8px;border-radius:12px" src="data:image/png;base64,${j.qr_base64}">`:'')+
        `<div style="font-size:12px;color:#8ea0b5;max-width:320px;word-break:break-all">${j.mock?'<b style="color:var(--warn,#ffc857)">Modo de teste:</b> sem token do Mercado Pago configurado no servidor. ':''}${j.valor?('Valor: R$ '+Number(j.valor).toFixed(2).replace('.',',')):''}</div>`+
        (j.copia_cola?`<div class="mono" id="licCopia" style="font-size:11px;color:#eef2f8;max-width:320px;word-break:break-all">${j.copia_cola}</div>`:'');
    }catch(e){q.innerHTML='<div style="color:#ff6b6b;font-size:12px">Não foi possível gerar o Pix: '+String(e.message||e).replace(/</g,'&lt;')+'</div>';}
  }

  /* ---------- painel do dono ---------- */
  function painel(alvo){
    if(!alvo)return;const d=didCache;const e=estado;
    alvo.innerHTML=`<dl class="kv"><dt>Situação</dt><dd>${bloqueado?'<span class="badge bad">ACESSO SUSPENSO</span>':'<span class="badge ok">SISTEMA ATIVO ✅</span>'}</dd>
      <dt>Plano</dt><dd>${e?(e.plano==='trial'?'Trial de '+TRIAL_DIAS+' dias':PLANOS[e.plano]?PLANOS[e.plano].n:e.plano):'—'}</dd>
      <dt>Início</dt><dd>${e?new Date(e.inicio).toLocaleDateString('pt-BR'):'—'}</dd>
      <dt>Válido até</dt><dd>${e?new Date(e.expira).toLocaleDateString('pt-BR')+' ('+diasRestantes()+' dias)':'—'}</dd>
      <dt>Código da licença</dt><dd class="mono">${e&&e.licCode?e.licCode:'— (aguardando sincronizar)'}</dd>
      <dt>DID (aparelho)</dt><dd class="mono">${d||'—'}</dd>
      <dt>Última validação</dt><dd>${e&&e.ultimoSync?new Date(e.ultimoSync).toLocaleString('pt-BR')+(e.online?' · online':' · offline (tolerância 72h)'):'—'}</dd></dl>
      <div class="fld" style="margin-top:10px"><label>WhatsApp do suporte (para o botão de ajuda)</label><input id="licZapSuporte" inputmode="tel" value="${cfg.zapSuporte?esc(cfg.zapSuporte()):''}"></div>
      <button class="btn ghost sm" id="licSync">SINCRONIZAR AGORA</button>
      <p class="small mut" style="margin:8px 0 0">Para renovar ou contratar um plano, aguarde a tela de bloqueio ou fale com o suporte.</p>`;
    const i=alvo.querySelector('#licZapSuporte');if(i){i.oninput=()=>i.value=i.value.replace(/\D/g,'').slice(0,13);i.onchange=()=>{try{const db=JSON.parse(localStorage.getItem('negrets_v6')||'null');if(db&&db.config){db.config.lic=db.config.lic||{};db.config.lic.zapSuporte=i.value;localStorage.setItem('negrets_v6',JSON.stringify(db));toastOk('WhatsApp do suporte salvo');}}catch(e){}};}
    const s=alvo.querySelector('#licSync');if(s)s.onclick=async()=>{s.textContent='SINCRONIZANDO…';await ciclar(true);s.textContent='SINCRONIZAR AGORA';painel(alvo);};
  }
  function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function toastOk(m){try{if(window.toast)toast(m,'ok');else alert(m);}catch(e){}}

  function iniciar(c){
    cfg=c||{};carregar();
    did().then(d=>{didCache=d;return ciclar(true);}).catch(()=>{if(!carregar()){estado={ativo:true,expira:Date.now()+TRIAL_DIAS*86400000,inicio:Date.now(),plano:'trial',licCode:'',ultimoSync:0,online:false};salvar();liberar();selo();}});
    if(timer)clearInterval(timer);timer=setInterval(()=>ciclar(false),SYNC_MS);
    if(!onlineOk){onlineOk=true;window.addEventListener('online',()=>ciclar(true));} // um único ouvinte mesmo com vários logins
  }
  window.LicGate={iniciar,sincronizar:ciclar,painel,selo,trialTexto,estado:()=>estado,did,PLANOS,ativo:()=>!bloqueado&&(estado?Date.now()<=estado.expira||tolerante():false)};
})();
