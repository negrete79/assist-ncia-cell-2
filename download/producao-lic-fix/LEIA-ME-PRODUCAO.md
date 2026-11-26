# CORREÇÃO DO BUG DO PLANO — PACOTE DE PRODUÇÃO

## O que é este pacote

Este pacote foi montado **a partir do seu app.html de produção real** (o
arquivo que você colou), não do repositório. Ele contém as duas metades da
correção do bug que fazia o plano virar "Plano vitalício" sem vencimento
depois de F5 / VERIFICAR AGORA.

## O que o seu arquivo de produção já tinha

- O `planoAtualTxt` corrigido (vitalício só quando o tipo é explícito) ✓
- Todo o resto do código de licença idêntico à versão corrigida ✓

O que faltava era **somente o `lic-gate.js` novo** (persistência do plano
no aparelho) — e o seu servidor servia o antigo (`?v=15`).

## O que mudou no app.html deste pacote (só 3 linhas)

1. `<script src="/lic-gate.js?v=15">` → `?v=16` — força o aparelho a
   baixar o lic-gate.js novo (sem isso o celular continua usando o antigo
   em cache);
2. Removido o `alert('achou o case osGar id=…')` de debug que aparecia
   para o lojista a cada toque no botão 🏆 GARANTIA de uma OS;
3. O botão 🏆 GARANTIA tinha dois caminhos de clique ao mesmo tempo
   (onclick inline + data-act) e abria o certificado duas vezes — ficou
   só o caminho padrão (data-act), igual aos outros botões da linha.

Nada mais mudou: CPF do cliente, cor do aparelho, catálogo, OS, Vendas,
Caixa, layout — tudo intacto, exatamente como está na sua produção hoje.

## O lic-gate.js novo (a correção principal)

- Ao ativar chave (30/60/90 dias, 1 ano), salva no aparelho:
  `negrets_plano` (ex.: "Chave — 30 dias"), `negrets_vencimento` (ISO,
  ex.: 2026-12-25) e `negrets_tipo` (ex.: chave_30_dias);
- Vitalício SOMENTE com tipo='vitalicio' explícito — nunca por falta de
  data; se o servidor responder sem data, o app mantém a última salva;
- Load da página, VERIFICAR AGORA e o sync automático de 5 min só LÊEM —
  nada apaga ou sobrescreve o vencimento; dias restantes sempre
  recalculados por vencimento − hoje;
- Painel do Dia e Gerenciar Plano mostram sempre o mesmo valor.

## Como subir (2 arquivos)

1. Substitua o `app.html` na raiz do site pelo deste pacote;
2. Substitua o `lic-gate.js` na raiz do site pelo deste pacote.

Não precisa mexer em nada do servidor Node nem do banco. Quem já ativou
com chave e perdeu a data: no 1º carregamento com o arquivo novo o
"sistema ativo" volta e, se o aparelho ainda guarda o cache antigo sem
data, basta ativar de novo com a MESMA chave (ela não gasta na mesma
loja — é idempotente).

## Testado de ponta a ponta

Ativar chave de 30 dias → F5 ×3 → fechar e reabrir o app → VERIFICAR
AGORA: "Chave — 30 dias / Vencimento: 25 Dez 2026 / 30 dias restantes"
em todas as vezes (o plano não muda mais sozinho).
