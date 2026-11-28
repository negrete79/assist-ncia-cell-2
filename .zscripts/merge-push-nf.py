#!/usr/bin/env python3
"""Merge do histórico remoto (uploads web) com o histórico local (workspace).
Arquivos em conflito (add/add com conteúdo diferente) são resolvidos pelo lado
com commit mais recente. Nada é descartado: arquivos exclusivos de cada lado
são preservados."""
import subprocess, sys, datetime

CWD = '/home/z/my-project'

def run(*args, check=False):
    r = subprocess.run(args, capture_output=True, text=True, cwd=CWD)
    if check and r.returncode != 0:
        print('ERRO:', ' '.join(args), '\n', r.stdout, r.stderr)
        sys.exit(1)
    return r

# 1. árvores
local = set(run('git', 'ls-tree', '-r', '--name-only', 'main').stdout.splitlines())
remote = set(run('git', 'ls-tree', '-r', '--name-only', 'origin/main').stdout.splitlines())
both = sorted(local & remote)
print(f'locais={len(local)} remotos={len(remote)} em_comum={len(both)}')

# 2. diferença de conteúdo entre os dois tips
diff = set(run('git', 'diff', '--name-only', 'origin/main', 'main').stdout.splitlines())
differing = [f for f in both if f in diff]
print(f'arquivos em comum com conteúdo DIFERENTE: {len(differing)}')

# 3. lado mais recente por arquivo
decisions = []
for f in differing:
    lt = int(run('git', 'log', '-1', '--format=%at', 'main', '--', f).stdout.strip() or 0)
    rt = int(run('git', 'log', '-1', '--format=%at', 'origin/main', '--', f).stdout.strip() or 0)
    side = 'local' if lt >= rt else 'remote'
    decisions.append((f, side, lt, rt))

fmt = lambda t: datetime.datetime.fromtimestamp(t).strftime('%d/%m %H:%M') if t else '-'
print('\n### Arquivos divergentes -> lado escolhido (mais recente)')
for f, side, lt, rt in decisions:
    print(f'{side:6s} L={fmt(lt)} R={fmt(rt)}  {f}')

with open('/tmp/nf-resolve.txt', 'w') as fh:
    for f, side, *_ in decisions:
        fh.write(f'{side}\t{f}\n')

# 4. merge sem commit (para resolver conflitos)
m = run('git', 'merge', 'origin/main', '--allow-unrelated-histories', '--no-commit',
        '-m', 'Merge: histórico de uploads do GitHub + workspace local (resolução por edição mais recente)')
print('\n### merge rc =', m.returncode)
conflicted = [l for l in run('git', 'diff', '--name-only', '--diff-filter=U').stdout.splitlines()]
print(f'conflitos: {len(conflicted)}')

# 5. resolver cada conflito pelo lado mais recente
dec_map = {f: side for f, side, *_ in decisions}
for f in conflicted:
    side = dec_map.get(f)
    if side is None:  # conflito fora da lista (raro) -> mantém local
        side = 'local'
    ref = 'main' if side == 'local' else 'origin/main'
    run('git', 'checkout', ref, '--', f, check=True)
    run('git', 'add', '--', f)
    print(f'resolvido ({side}): {f}')

# 6. status pós-resolução
st = run('git', 'status', '--porcelain')
unmerged = [l for l in st.stdout.splitlines() if l.startswith(('UU', 'AA', 'DD', 'AU', 'UA', 'DU', 'UD'))]
print(f'\nrestantes não resolvidos: {len(unmerged)}')
if unmerged:
    for l in unmerged:
        print(l)
    sys.exit(2)

c = run('git', 'commit', '--no-edit', check=True)
print('\ncommit do merge:')
print(run('git', 'log', '-1', '--format=%h %s').stdout.strip())
print('arquivos no merge:', len(run('git', 'diff', '--name-only', 'HEAD^1', 'HEAD').stdout.splitlines()), 'vs 1º pai')
