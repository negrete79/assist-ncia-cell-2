#!/usr/bin/env python3
"""Patch v1.9.9.13 sobre a versão colada (já v1.9.9.12 interna).
Cada substituição exige correspondência única — se algo não bater, o script
para e lista, sem gravar o arquivo pela metade.

Mudanças (todas aditivas, tudo pode ficar em branco):
 1. IE/IM: campos persistem (cfgFill/cfgSave) + máscara CPF no campo CNPJ
 2. Logo PNG do dispositivo em Configurações (preview, remover, pode ficar em branco)
 3. Campo LINK DA NOTA (opcional) no formulário da NF (salvo na nota)
 4. Nº da NF na OS: já existia no card; agora também no PDF A4 da OS
 5. PDF/impressão da NF: logo (se houver) + IE/IM + link; WhatsApp com IE/IM + link
 6. PDF A4 da OS: logo personalizada (se houver) + IE/IM na linha de contato
"""
import sys

PATH = '/home/z/my-project/work-nf/negrets-v1.9.9.13/site/app.html'
src = open(PATH, encoding='utf-8').read()

R = []  # (old, new, descrição)

# ---------- 1a. rótulo do campo CNPJ -> CNPJ OU CPF ----------
R.append((
    '<span>CNPJ (SAI NO CUPOM E NAS OS)</span>',
    '<span>CNPJ OU CPF (SAI NO CUPOM E NAS OS)</span>',
    'rótulo CNPJ OU CPF',
))

# ---------- 1b. máscara aceita CPF (<=11 dígitos) ----------
R.append((
    """function maskCnpj(el){const d=String(el.value||'').replace(/\\D/g,'').slice(0,14);let v=d;
  if(d.length>12)""",
    """function maskCnpj(el){const d=String(el.value||'').replace(/\\D/g,'').slice(0,14);let v=d;
  if(d.length<=11)v=d.length>9?d.replace(/^(\\d{3})(\\d{3})(\\d{3})(\\d{1,2}).*/,'$1.$2.$3-$4'):d.length>6?d.replace(/^(\\d{3})(\\d{3})(\\d{1,3}).*/,'$1.$2.$3'):d.length>3?d.replace(/^(\\d{3})(\\d{1,3}).*/,'$1.$2'):d;
  else if(d.length>12)""",
    'máscara CPF',
))

# ---------- 1c. IE/IM: rótulo já existe; agora persistem ----------
R.append((
    """  $('cCnpj').value=c.loja.cnpj||'';
  $('cCid').value=c.loja.cidade||'';$('cRod').value=c.loja.rodape||'';""",
    """  $('cCnpj').value=c.loja.cnpj||'';$('cIe').value=c.loja.ie||'';$('cIm').value=c.loja.im||'';logoFill();
  $('cCid').value=c.loja.cidade||'';$('cRod').value=c.loja.rodape||'';""",
    'cfgFill carrega IE/IM',
))
R.append((
    """  c.loja.cnpj=$('cCnpj').value.trim();
  c.loja.zap=$('cZap').value.trim();""",
    """  c.loja.cnpj=$('cCnpj').value.trim();
  c.loja.ie=$('cIe').value.trim();c.loja.im=$('cIm').value.trim();
  c.loja.zap=$('cZap').value.trim();""",
    'cfgSave grava IE/IM',
))

# ---------- 2. logo: HTML no bloco LOJA & CUPOM (logo depois de IE/IM) ----------
R.append((
    """<label class="fld"><span>INSCRIÇÃO MUNICIPAL</span><input id="cIm" placeholder="Ex.: 123456"></label>""",
    """<label class="fld"><span>INSCRIÇÃO MUNICIPAL</span><input id="cIm" placeholder="Ex.: 123456"></label>
    <div class="fld" style="margin-top:8px"><span>LOGO DA LOJA (PNG — SAI NO PDF DA NOTA E DA OS)</span>
      <div style="display:flex;align-items:center;gap:10px;margin-top:6px;flex-wrap:wrap">
        <img id="logoPrev" alt="logo da loja" style="display:none;width:52px;height:52px;object-fit:contain;border:1.5px solid rgba(212,175,55,.45);border-radius:8px;background:#fff;padding:3px">
        <span id="logoVazio" class="m-note" style="margin:0">Sem logo — pode ficar em branco</span>
        <input id="cLogoFile" type="file" accept="image/png,image/jpeg" style="display:none" onchange="logoPick(this)">
        <button class="btn ghost sm" type="button" onclick="document.getElementById('cLogoFile').click()">📱 PUXAR DO DISPOSITIVO</button>
        <button class="btn ghost sm" type="button" id="logoDel" style="display:none" onclick="logoDel()">REMOVER</button>
      </div>
    </div>""",
    'HTML logo na config',
))

# ---------- 2b. logo: funções (antes de bkcStFill) ----------
R.append((
    """function bkcStFill(){""",
    """/* ---------- LOGO DA LOJA (PNG/JPG do dispositivo — opcional) ---------- */
function logoFill(){
  const lg=DB.config.loja.logo||'';
  const im=$('logoPrev'),vz=$('logoVazio'),dl=$('logoDel');
  if(!im)return;
  if(lg){im.src=lg;im.style.display='block';vz.style.display='none';dl.style.display='inline-block';}
  else{im.removeAttribute('src');im.style.display='none';vz.style.display='inline';dl.style.display='none';}
}
function logoPick(inp){
  const f=inp.files&&inp.files[0];if(!f)return;
  if(!/^image\\/(png|jpeg)$/.test(f.type)){toast('Use um arquivo PNG ou JPG.');inp.value='';return;}
  const rd=new FileReader();
  rd.onload=()=>{
    const img=new Image();
    img.onload=()=>{
      const MAX=280,escL=Math.min(1,MAX/Math.max(img.width,img.height,1));
      const cv=document.createElement('canvas');
      cv.width=Math.max(1,Math.round(img.width*escL));cv.height=Math.max(1,Math.round(img.height*escL));
      try{cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);}catch(e){toast('Não deu para ler a imagem.');return;}
      let url;try{url=cv.toDataURL('image/png');}catch(e){toast('Não deu para processar a imagem.');return;}
      if(url.length>220000){toast('Imagem muito grande — use uma menor (ex.: salvada em tamanho médio).');return;}
      DB.config.loja.logo=url;save();logoFill();toast('Logo salva ✓ sai no PDF da nota e da OS.');
    };
    img.onerror=()=>{toast('Arquivo de imagem inválido.');};
    img.src=rd.result;
  };
  rd.readAsDataURL(f);inp.value='';
}
function logoDel(){DB.config.loja.logo='';save();logoFill();toast('Logo removida.');}
function bkcStFill(){""",
    'funções logo',
))

# ---------- 3. campo LINK DA NOTA no formulário ----------
R.append((
    """  <label class="fld req" style="margin-top:6px"><span>NÚMERO DA NOTA FISCAL</span><input id="nfNum" inputmode="numeric" placeholder="Número que a prefeitura gerou" autocomplete="off"></label>""",
    """  <label class="fld" style="margin-top:6px"><span>LINK DA NOTA — PDF/DOCUMENTO (OPCIONAL)</span><input id="nfLink" inputmode="url" placeholder="Cole aqui o link da nota emitida (pode ficar vazio)" autocomplete="off"></label>
  <label class="fld req" style="margin-top:6px"><span>NÚMERO DA NOTA FISCAL</span><input id="nfNum" inputmode="numeric" placeholder="Número que a prefeitura gerou" autocomplete="off"></label>""",
    'campo nfLink no form',
))

# ---------- 3b. limpa nfLink ao abrir (manual e via OS) ----------
R.append((
    """  ['nfCli','nfDoc','nfDesc','nfVal','nfNum'].forEach(k=>{$(k).value='';});""",
    """  ['nfCli','nfDoc','nfDesc','nfVal','nfNum','nfLink'].forEach(k=>{$(k).value='';});""",
    'nfNew limpa nfLink',
))
R.append((
    """  $('nfDoc').value=cpfAchado||'';""",
    """  $('nfDoc').value=cpfAchado||'';
  $('nfLink').value='';""",
    'nfCtxFill limpa nfLink',
))

# ---------- 3c. nfSaveNow grava o link ----------
R.append((
    """    data:$('nfDt').value||nfToday(),criado:Date.now()};""",
    """    data:$('nfDt').value||nfToday(),link:$('nfLink').value.trim(),criado:Date.now()};""",
    'nfSaveNow grava link',
))

# ---------- 3d. nfDet mostra o link ----------
R.append((
    """    '<div style="color:var(--mut);font-size:12px;margin-top:8px">OS vinculada: '+(n.osId?(o?esc(o.num):esc(n.osId)):'— (nota manual)')+'</div>'+""",
    """    '<div style="color:var(--mut);font-size:12px;margin-top:8px">OS vinculada: '+(n.osId?(o?esc(o.num):esc(n.osId)):'— (nota manual)')+'</div>'+
    ((n.link)?'<div style="margin-top:6px;font-size:12.5px">🔗 <a href="'+esc(n.link)+'" target="_blank" rel="noopener" style="color:var(--gold);word-break:break-all">'+esc(n.link)+'</a></div>':'')+""",
    'nfDet mostra link',
))

# ---------- 3e. nfCopy inclui o link ----------
R.append((
    """    'Valor total: '+money(n.valor||0)+'\\n'+""",
    """    'Valor total: '+money(n.valor||0)+'\\n'+
    (n.link?'Link da nota: '+n.link+'\\n':'')+""",
    'nfCopy inclui link',
))

# ---------- 5a. nfWa: IE/IM ----------
R.append((
    """    +(L.cnpj?'CNPJ: '+L.cnpj+'\\n':'')""",
    """    +(L.cnpj?'CNPJ: '+L.cnpj+'\\n':'')
    +(L.ie?('Inscrição Estadual: '+L.ie+'\\n'):'')
    +(L.im?('Inscrição Municipal: '+L.im+'\\n'):'')""",
    'nfWa IE/IM',
))

# ---------- 5b. nfWa: link ----------
R.append((
    """    +'Nota emitida no site da prefeitura — nº '+n.num+'.\\n'""",
    """    +'Nota emitida no site da prefeitura — nº '+n.num+'.\\n'
    +(n.link?('\\nLink da nota: '+n.link+'\\n'):'')""",
    'nfWa link',
))

# ---------- 5c. nfNotaHTML: logo personalizada no lugar do losango ----------
R.append((
    """    +'<svg width="50" height="50" viewBox="0 0 72 72" style="flex:0 0 auto"><path d="M36 4 68 36 36 68 4 36Z" fill="none" stroke="#000" stroke-width="3"/><path d="M36 15 57 36 36 57 15 36Z" fill="none" stroke="#000" stroke-width="1.3"/><text x="36" y="47" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#000" text-anchor="middle">N</text></svg>'""",
    """    +(L.logo?'<img src="'+L.logo+'" width="50" height="50" style="flex:0 0 auto;object-fit:contain" alt="logo da loja">':'<svg width="50" height="50" viewBox="0 0 72 72" style="flex:0 0 auto"><path d="M36 4 68 36 36 68 4 36Z" fill="none" stroke="#000" stroke-width="3"/><path d="M36 15 57 36 36 57 15 36Z" fill="none" stroke="#000" stroke-width="1.3"/><text x="36" y="47" font-family="Georgia,serif" font-size="30" font-weight="bold" fill="#000" text-anchor="middle">N</text></svg>')""",
    'nfNotaHTML logo',
))

# ---------- 5d. nfNotaHTML: IE/IM no cabeçalho ----------
R.append((
    """    +(L.cnpj?'<div style="font-size:11px;margin-top:1px">CNPJ: '+esc(L.cnpj)+'</div>':'')""",
    """    +(L.cnpj?'<div style="font-size:11px;margin-top:1px">CNPJ: '+esc(L.cnpj)+'</div>':'')
    +(L.ie?'<div style="font-size:11px">Inscrição Estadual: '+esc(L.ie)+'</div>':'')
    +(L.im?'<div style="font-size:11px">Inscrição Municipal: '+esc(L.im)+'</div>':'')""",
    'nfNotaHTML IE/IM',
))

# ---------- 5e. nfNotaHTML: caixa do link antes das assinaturas ----------
R.append((
    """    +'<div style="margin-top:16mm;display:flex;justify-content:space-between;gap:12mm;font-size:11px">'""",
    """    +(n.link?'<div style="margin-top:6mm;border:1.2px solid #000;padding:2.5mm 3mm;font-size:11px"><b>LINK DA NOTA:</b> <span style="word-break:break-all">'+esc(n.link)+'</span></div>':'')
    +'<div style="margin-top:16mm;display:flex;justify-content:space-between;gap:12mm;font-size:11px">'""",
    'nfNotaHTML caixa do link',
))

# ---------- 6a. OS PDF: logo personalizada (fallback = losango desenhado) ----------
R.append((
    """  doc.setDrawColor(212,175,55);doc.setLineWidth(.9);
  doc.line(105,26,127,48);doc.line(127,48,105,70);doc.line(105,70,83,48);doc.line(83,48,105,26);
  doc.setLineWidth(.3);
  doc.line(105,35,116,48);doc.line(116,48,105,61);doc.line(105,61,94,48);doc.line(94,48,105,35);
  doc.setFont('times','bold');doc.setFontSize(22);doc.setTextColor(212,175,55);doc.text('N',105,55.5,{align:'center'});""",
    """  const Llogo=DB.config.loja.logo||'';
  if(Llogo){try{doc.addImage(Llogo,'PNG',91,25,28,28);}catch(e){
    doc.setDrawColor(212,175,55);doc.setLineWidth(.9);
    doc.line(105,26,127,48);doc.line(127,48,105,70);doc.line(105,70,83,48);doc.line(83,48,105,26);
    doc.setLineWidth(.3);
    doc.line(105,35,116,48);doc.line(116,48,105,61);doc.line(105,61,94,48);doc.line(94,48,105,35);
    doc.setFont('times','bold');doc.setFontSize(22);doc.setTextColor(212,175,55);doc.text('N',105,55.5,{align:'center'});
  }}else{
    doc.setDrawColor(212,175,55);doc.setLineWidth(.9);
    doc.line(105,26,127,48);doc.line(127,48,105,70);doc.line(105,70,83,48);doc.line(83,48,105,26);
    doc.setLineWidth(.3);
    doc.line(105,35,116,48);doc.line(116,48,105,61);doc.line(105,61,94,48);doc.line(94,48,105,35);
    doc.setFont('times','bold');doc.setFontSize(22);doc.setTextColor(212,175,55);doc.text('N',105,55.5,{align:'center'});
  }""",
    'OS PDF logo condicional',
))

# ---------- 6b. OS PDF: IE/IM na linha de contato ----------
R.append((
    """  const cont=[L.cnpj?'CNPJ: '+L.cnpj:'',L.endereco,L.zap?'WhatsApp: '+limpaTel(L.zap):''].filter(Boolean).join('  •  ');""",
    """  const cont=[L.cnpj?'CNPJ: '+L.cnpj:'',L.ie?'IE: '+L.ie:'',L.im?'IM: '+L.im:'',L.endereco,L.zap?'WhatsApp: '+limpaTel(L.zap):''].filter(Boolean).join('  •  ');""",
    'OS PDF contato com IE/IM',
))

# ---------- 4. OS PDF: nº da NF na OS ----------
R.append((
    """  doc.text('Emitida em '+fmtDT(o.data),105,117,{align:'center'});""",
    """  doc.text('Emitida em '+fmtDT(o.data),105,117,{align:'center'});
  const _nfOs=nfByOs(o.id);
  if(_nfOs){doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(30,30,30);doc.text('NOTA FISCAL Nº '+_nfOs.num,105,122,{align:'center'});}""",
    'OS PDF nº da NF',
))

# ---------- aplicar ----------
# âncoras idênticas em PDFs irmãos (pdfJs/finPDF/pdfOsDoc): substitui TODAS
MULTI = {'OS PDF logo condicional': 2, 'OS PDF contato com IE/IM': 3}
falhas = []
for old, new, desc in R:
    exp = MULTI.get(desc, 1)
    n = src.count(old)
    if n != exp:
        falhas.append((desc, n, old[:90]))
        continue
    src = src.replace(old, new) if exp > 1 else src.replace(old, new, 1)

if falhas:
    print('ÂNCORAS COM PROBLEMA (não gravou):')
    for desc, n, prev in falhas:
        print(f'  [{n}x] {desc}: {prev!r}')
    sys.exit(1)

open(PATH, 'w', encoding='utf-8').write(src)
print(f'OK — {len(R)} substituições aplicadas em {PATH}')
print('tamanho novo:', len(src.encode("utf-8")), 'bytes')
