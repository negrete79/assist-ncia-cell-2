/* Remove o bloco "CARRINHO VERDE + MODAL - V5" (botão flutuante verde,
   modal próprio e script) do app original. O carrinho NATIVO do PDV
   (aba Caixa) continua intacto. */
import { readFileSync, writeFileSync } from 'fs'

const f = 'app-source/app-original.html'
let s = readFileSync(f, 'utf8')

const ini = '<!-- ===== CARRINHO VERDE + MODAL - V5 ===== -->'
const fim = '</body>'
const a = s.indexOf(ini)
const b = s.indexOf(fim, a)
if (a < 0) {
  console.log('bloco do carrinho verde não encontrado — nada a fazer')
  process.exit(0)
}
if (b < 0) throw new Error('marcador </body> não encontrado após o bloco')
s = s.slice(0, a) + s.slice(b)
writeFileSync(f, s)
console.log('carrinho verde removido. tamanho final:', s.length)
