#!/usr/bin/env python3
"""Valida sintaxe de todos os <script> inline do app.html com node --check."""
import re, subprocess, sys

PATH = '/home/z/my-project/work-nf/negrets-v1.9.9.13/site/app.html'
html = open(PATH, encoding='utf-8').read()

blocks = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, re.S | re.I)
print(f'blocos <script> inline: {len(blocks)}')
falhas = 0
for i, b in enumerate(blocks):
    if not b.strip():
        continue
    p = f'/tmp/app_script_{i}.js'
    open(p, 'w', encoding='utf-8').write(b)
    r = subprocess.run(['node', '--check', p], capture_output=True, text=True)
    status = 'OK' if r.returncode == 0 else 'ERRO'
    print(f'  bloco {i} ({len(b)} ch): {status}')
    if r.returncode:
        falhas += 1
        print(r.stderr[:800])

# checagens estruturais rápidas
checks = [
    ('logoPick', 'logoPick(this)'),
    ('logoFill chamado no cfgFill', 'logoFill();'),
    ('IE/IM salvos', "c.loja.ie=$('cIe').value.trim();c.loja.im=$('cIm').value.trim();"),
    ('nfLink no form', 'id="nfLink"'),
    ('nfLink salvo na nota', 'link:$('),
    ('NF nº no PDF da OS', "NOTA FISCAL Nº '+_nfOs.num"),
    ('logo no PDF da OS', "doc.addImage(Llogo,'PNG',91,25,28,28)"),
    ('logo na NF (img)', 'L.logo?\'<img src="'),
    ('IE/IM na NF', "Inscrição Estadual: '+esc(L.ie)"),
    ('caixa do link na NF', 'LINK DA NOTA:</b>'),
]
print('\nchecagens de presença:')
for nome, alvo in checks:
    ok = alvo in html
    print(f'  [{"✓" if ok else "✗ FALTA"}] {nome}')
    if not ok:
        falhas += 1

print('\nRESULTADO:', 'TUDO OK' if falhas == 0 else f'{falhas} problema(s)')
sys.exit(0 if falhas == 0 else 1)
