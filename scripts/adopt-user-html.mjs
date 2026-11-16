/* Adota o HTML do usuário (com o CARRINHO VERDE V5) como novo
   app-source/app-original.html, removendo apenas:
   - a linha do gate (<script src="/lic-gate.js?v=2"></script>) — injetada
     de novo automaticamente pelo inject-gate.mjs;
   - o bloco manual "SELO LICENÇA - DINÂMICO" (lia chaves de localStorage
     que não existem neste sistema → ficava sempre em "VITALÍCIA";
     substituído pelo selo dinâmico do lic-gate.js v1.2).
   O carrinho fica preservado na fonte oficial. */
import { readFileSync, writeFileSync, copyFileSync } from 'fs'

const SRC = 'upload/Pasted Content_1794852398894.txt'
const OUT = 'app-source/app-original.html'

let html = readFileSync(SRC, 'utf8')

// 1) backup de segurança do original atual
copyFileSync(OUT, '/tmp/app-original.backup.html')

// 2) remove a linha do gate
const gateRe = /^.*<script src="\/lic-gate\.js\?v=\d+"><\/script>.*\r?\n/m
if (!gateRe.test(html)) throw new Error('tag do gate não encontrada')
html = html.replace(gateRe, '')

// 3) remove o bloco do selo manual (marcador → marcador, inclusivos)
const START = '<!-- ===== SELO LICENÇA - DINÂMICO ===== -->'
const END = '<!-- ===== FIM DO SELO ===== -->'
const a = html.indexOf(START)
const b = html.indexOf(END)
if (a < 0 || b < 0 || b < a) throw new Error('bloco do selo não encontrado')
if (html.indexOf(START, a + 1) >= 0) throw new Error('marcador do selo duplicado')
html = html.slice(0, a) + html.slice(b + END.length)

// 4) sanitiza eventuais quebras duplas deixadas pelas remoções
html = html.replace(/\n{3,}/g, '\n\n')

// 5) garante que o carrinho V5 continua lá
if (!html.includes('CARRINHO VERDE + MODAL - V5')) throw new Error('carrinho V5 desapareceu — abortado')

// 6) grava como nova fonte oficial
writeFileSync(OUT, html)
console.log('app-source/app-original.html atualizado:')
console.log('  - gate removido (será reinjetado com v=3)')
console.log('  - selo manual removido (agora é dinâmico via lic-gate.js)')
console.log('  - carrinho V5 preservado ✓')
console.log('  - tamanho:', html.length, 'bytes')
