/* Sincroniza a fonte oficial com o public/app.html atual.
   Fluxo de trabalho do projeto:
     - app-source/app-original.html é a FONTE (sem o gate);
     - node scripts/inject-gate.mjs regenera public/app.html a partir dela
       (única diferença: a linha <script src="/lic-gate.js?v=12"></script>);
     - quando o public/app.html é editado direto (correções no app da loja),
       rode ESTE script pra trazer as mudanças de volta pra fonte oficial —
       senão a próxima rodada do inject-gate apaga as novidades.
   Uso: node scripts/sync-from-app.mjs */
import { readFileSync, writeFileSync, copyFileSync } from 'fs'

const APP = 'public/app.html'
const OUT = 'app-source/app-original.html'

let html = readFileSync(APP, 'utf8')

// 1) backup de segurança da fonte atual
copyFileSync(OUT, '/tmp/app-original.backup.html')

// 2) remove a linha do gate (é reinjetada pelo inject-gate.mjs)
const gateRe = /^.*<script src="\/lic-gate\.js\?v=\d+"><\/script>.*\r?\n/m
if (!gateRe.test(html)) throw new Error('tag do gate não encontrada em public/app.html')
html = html.replace(gateRe, '')

// 3) sanitiza quebras triplas deixadas pela remoção
html = html.replace(/\n{3,}/g, '\n\n')

// 4) grava como nova fonte oficial
writeFileSync(OUT, html)

console.log('app-source/app-original.html sincronizado com public/app.html:')
console.log('  - linha do gate removida (inject-gate.mjs reinjeta com v=12)')
console.log('  - tamanho:', html.length, 'bytes')
console.log('  - backup da fonte anterior: /tmp/app-original.backup.html')
console.log('Agora rode: node scripts/inject-gate.mjs (regenera o app idêntico ao atual)')
