#!/usr/bin/env python3
"""Cria public/teste-selo-antigo.html = app.html atual + o bloco manual antigo
   ("SELO LICENÇA - DINÂMICO" com texto fixo LICENÇA ATIVADA • VITALÍCIA)
   injetado no PAINEL, para provar que o scrubLegacySelo() do lic-gate v1.6
   remove o bloco em tempo de execução mesmo em um HTML velho."""
import re

SRC = 'public/app.html'
OUT = 'public/teste-selo-antigo.html'

LEGACY = '''  <!-- ===== SELO LICENÇA - DINÂMICO ===== -->
  <div id="seloLicenca" style="display:flex;align-items:center;justify-content:center;gap:8px;margin:10px 0 14px;padding:9px 12px;border-radius:999px;border:1px solid #d4af37;background:linear-gradient(180deg,#3a2c00,#1a1400);box-shadow:0 0 20px rgba(212,175,55,.5),inset 0 0 14px rgba(212,175,55,.25);text-align:center">
    <span id="seloIcone" style="font-size:18px;line-height:1">👑</span>
    <span id="seloTexto" style="font-size:11px;font-weight:900;letter-spacing:.14em;color:#ffd700">LICENÇA ATIVADA • VITALÍCIA</span>
    <span style="display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:50%;background:#22c55e;color:#fff;font-size:11px;font-weight:900;line-height:1">✔</span>
  </div>
  <script>
  (function atualizarSelo(){
    var loja = JSON.parse(localStorage.getItem('loja') || localStorage.getItem('licenca') || '{}');
    var dias = parseInt(loja.dias || loja.plano_dias || localStorage.getItem('licenca_dias') || 0);
    var tipo = String(loja.tipo || loja.plano || localStorage.getItem('licenca_tipo') || '').toLowerCase();
    var selo = document.getElementById('seloLicenca');
    if(!selo) return;
    // chaves não existem neste sistema → cai no default VITALÍCIA (o bug relatado)
    if(dias > 0 || tipo === 'vitalicia'){ /* nunca entra aqui */ }
  })();
  </script>
  <!-- ===== FIM DO SELO ===== -->
'''

html = open(SRC, encoding='utf-8').read()
if 'seloLicenca' in html:
    raise SystemExit('app.html já contém seloLicenca — abortando')
anchor = '<div class="t-title">PAINEL DO DIA'
if anchor not in html:
    raise SystemExit('âncora do painel não encontrada')
html = html.replace(anchor, LEGACY + anchor, 1)
open(OUT, 'w', encoding='utf-8').write(html)
print('criado', OUT, '-', len(html), 'bytes (bloco antigo injetado)')
