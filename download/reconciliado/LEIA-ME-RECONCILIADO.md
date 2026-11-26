# APP RECONCILIADO — produção + repositório em UMA versão (v1.9.9.2)

Base: o seu app.html de PRODUÇÃO (o que roda no seu aparelho hoje).
Nada do que você tem foi removido; o que faltava do repositório entrou
por cima, sem mexer em layout, cor, posição ou tamanho de nada.

## COMO SUBIR (2 arquivos, raiz do site)

1. `app.html`     → substitui o app.html atual
2. `lic-gate.js`  → substitui o lic-gate.js atual
(o app.html já pede `lic-gate.js?v=17`, então os celulares baixam o
novo sozinhos, mesmo com cache)

## O QUE FOI JUNTADO (produção + repositório)

| Recurso | De onde | Status |
|---|---|---|
| CPF do cliente com validador (cpfValido/soDig) + CPF na OS e no PDF | produção | mantido ✓ |
| Cor do aparelho (campo + no PDF) | produção | mantido ✓ |
| HISTÓRICO DE STATUS da OS, clientes com CPF | produção | mantido ✓ |
| Garantia (try/catch da produção) | produção | mantido ✓ |
| Catálogo com fotos na OS (botão CATÁLOGO agora funciona) | repositório | adicionado ✓ |
| Quantidade de peças na garantia ("2x Tela …") | repositório | adicionado ✓ |
| Banner da Black Friday / promo | produção | mantido ✓ |
| Layout v1.9.9 (☰ + ＋, sem barra inferior) | ambos (iguais) | mantido ✓ |
| Correção do bug do plano (persistência) | lic-gate v17 | mantido ✓ |

## O QUE FOI CRIADO / CORRIGIDO NESTA VERSÃO

1. **Painel profissional**: o cartão agora mostra o nome real do plano —
   "✓ ATIVO · Chave — 30 dias · Vencimento: 26 Dez 2026" (antes dizia só
   "Plano ativo"). Vitalício aparece sem data mesmo.
2. **Selo**: "ATIVADO ✅ • até DD/MM/AAAA" quando tem data; vitalício
   fica sem data.
3. **Limpeza de histórico** (Painel → MANUTENÇÃO): botão
   "🧹 LIMPAR HISTÓRICO DE VENDAS" com DUAS confirmações. Apaga só o
   histórico de vendas — não apaga OS, estoque, clientes nem caixa.
4. **Ativação na aba da loja** (Configurações → ATIVAÇÃO DO SISTEMA):
   mostra plano/vencimento salvos, com botões EDITAR ATIVAÇÃO (corrige
   plano/data salvas no aparelho) e EXCLUIR (apaga a ativação local — a
   licença real fica no servidor e o app reconfere sozinho). Também tem
   o botão 🔑 GERENCIAR PLANO / ATIVAR ali mesmo.
5. **Botão 🏆 GARANTIA consertado de verdade**: o case do dispatcher
   usava uma variável que não existia (`b` em vez de `t`) — por isso
   alguém tinha colado um `alert()` de debug e um onclick duplicado.
   Agora é um caminho só, sem alert, abre na primeira.
6. **Catálogo na OS ligado** (o botão existia sem o `data-act` — estava
   morto; agora abre o catálogo com fotos pra lançar na OS).
7. **Garantia com quantidade**: peças aparecem como "2x Tela iPhone 11"
   no certificado (e serviços aceitam os formatos antigo e novo).

## TESTADO DE PONTA A PONTA (navegador real)

- Ativar chave de 30 dias → plano/vencimento/tipo salvos ✓
- F5 ×3 + VERIFICAR AGORA + fechar/abrir → vencimento sempre presente ✓
- Painel: "✓ ATIVO · Chave — 30 dias · Vencimento: 26 Dez 2026" ✓
- Selo: "ATIVADO ✅ • até 26/12/2026" ✓
- EDITAR ATIVAÇÃO: salva e aplica; se o servidor tiver a data, o
  servidor prevalece na confirmação (fonte da verdade) ✓
- EXCLUIR: pede 2 confirmações, apaga o local e reconfere ✓
- LIMPAR HISTÓRICO: 2 vendas → 2 confirmações → 0 ✓
- Catálogo da OS abre ✓ · Garantia abre 1×, sem alert, com "2x …" ✓
- CPF (campo + validador), cor do aparelho, banner BF: presentes ✓

## OBSERVAÇÃO

Quem já estava com o plano "vitalício" errado: ao abrir com os arquivos
novos, o app volta a mostrar a data salva no aparelho; se o aparelho
estava sem data, reative com a MESMA chave (não gasta na mesma loja).
