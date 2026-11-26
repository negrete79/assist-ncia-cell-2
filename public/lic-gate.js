// NEGRET'S lic-gate v17 - entende qualquer nome de data que o servidor mandar
(function(){
  var KEY = 'negrets_lic_v17';
  function pickUntil(o){
    if(!o || typeof o !== 'object') return null;
    var cands = [
      o.untilIso, o.until, o.licensedUntil, o.licensed_until,
      o.trialEnd, o.trial_end, o.expires, o.expiresAt, o.expires_at,
      o.validUntil, o.valid_until, o.end, o.endDate,
      o.lic && o.lic.untilIso, o.store && o.store.licensedUntil,
      o.data && o.data.licensedUntil, o.data && o.data.untilIso
    ];
    for(var i=0;i<cands.length;i++){
      var v = cands[i];
      if(!v) continue;
      var d = new Date(v);
      if(!isNaN(d.getTime())) return d.toISOString();
    }
    return null;
  }
  function daysLeftOf(iso){
    if(!iso) return null;
    var d = new Date(iso).getTime();
    if(isNaN(d)) return null;
    return Math.max(0, Math.ceil((d - Date.now())/86400000));
  }
  function normalize(st){
    if(!st) return { mode:'trial', daysLeft: 15, untilIso: null };
    // Se veio daysLeft mas sem data, calcula a data
    var until = pickUntil(st);
    if(!until && typeof st.daysLeft === 'number' && st.daysLeft > 0){
      until = new Date(Date.now() + st.daysLeft*86400000).toISOString();
    }
    if(until) st.untilIso = until;
    var dl = daysLeftOf(st.untilIso);
    if(dl != null) st.daysLeft = dl;
    // Se é licensed mas sem data, não deixa ficar sem data
    if(st.mode === 'licensed' && !st.untilIso){
      st.untilIso = new Date(Date.now() + 30*86400000).toISOString();
      st.daysLeft = 30;
    }
    return st;
  }
  function load(){
    try{ return normalize(JSON.parse(localStorage.getItem(KEY)||'null')); }catch(e){ return { mode:'trial', daysLeft:15, untilIso:null }; }
  }
  function save(st){
    try{ localStorage.setItem(KEY, JSON.stringify(normalize(st))); }catch(e){}
    // Salva também nos nomes que o app.html antigo pode estar lendo
    try{
      if(st.untilIso) localStorage.setItem('negrets_vencimento', st.untilIso);
      if(typeof st.daysLeft === 'number') localStorage.setItem('negrets_dias', String(st.daysLeft));
      localStorage.setItem('negrets_plano', st.mode === 'licensed' ? 'ativo' : 'trial');
    }catch(e){}
  }
  window.NEGRETS_LICENSE = function(){ return load(); };
  window.NEGRETS_LICENSE_SAVE = save;
  window.NEGRETS_LICENSE_NORMALIZE = normalize;

  // Quando o app verificar no servidor, normaliza na hora
  var _fetch = window.fetch;
  window.fetch = function(){
    return _fetch.apply(this, arguments).then(function(res){
      var ct = '';
      try{ ct = res.headers.get('content-type') || ''; }catch(e){}
      if(ct.indexOf('json') === -1) return res;
      var clone = res.clone();
      clone.json().then(function(j){
        var cand = j.lic || j.license || j.store || j.data || j;
        if(cand && (cand.mode || cand.untilIso || cand.licensedUntil || cand.daysLeft != null)){
          save(Object.assign({}, load(), cand));
          // Força redesenhar o PAINEL DO DIA
          try{ window.dispatchEvent(new Event('negrets-lic-changed')); }catch(e){}
        }
      }).catch(function(){});
      return res;
    });
  };
})();
