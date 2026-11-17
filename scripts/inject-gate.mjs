/* Injeta a camada de licenciamento no app original.
   O app original fica intacto em app-source/app-original.html;
   public/app.html é gerado com UMA única tag <script> a mais. */
import { readFileSync, writeFileSync } from 'fs'

const src = readFileSync('app-source/app-original.html', 'utf8')
const tag = '<script src="/lic-gate.js?v=12"></script>'

if (src.includes('/lic-gate.js')) {
  writeFileSync('public/app.html', src)
  console.log('gate já presente — public/app.html regenerado sem alteração')
} else {
  if (!/<head>/i.test(src)) throw new Error('tag <head> não encontrada no app original')
  // injeta logo após <meta charset="UTF-8"> para carregar antes de tudo
  let out
  if (/<meta\s+charset="UTF-8">/i.test(src)) {
    out = src.replace(/<meta\s+charset="UTF-8">/i, (m) => m + '\n' + tag)
  } else {
    out = src.replace(/<head>/i, (m) => m + '\n' + tag)
  }
  if (out === src) throw new Error('injeção falhou')
  writeFileSync('public/app.html', out)
  console.log('public/app.html gerado — gate injetado (única diferença: 1 linha)')
}
