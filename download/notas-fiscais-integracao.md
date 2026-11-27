# NEGRET'S — Nota Fiscal Manual (guia de integração)

Emissão **100% manual**: sem API, sem Focus NFe, sem NFe.io, sem SEFAZ, sem certificado digital. O usuário emite a nota no site da prefeitura, por fora. O sistema só organiza os dados e guarda o número, vinculado à OS e ao cliente.

## Arquivos desta entrega

| Arquivo | O que é |
| --- | --- |
| `NEGRETS-pagina-de-vendas.html` | Página de vendas + **réplica funcional do sistema** com o módulo Notas Fiscais completo (menu, botão na OS, formulário, lista, busca, filtro, detalhes, nova nota manual). Funciona no celular. |
| `NEGRETS-v1.9.9.11.zip` | **APP REAL atualizado** (base v1.9.9.10) com o módulo Notas Fiscais integrado de verdade — menu, botão no card da OS, formulário, lista, filtros. Substitui a v1.9.9.10 (mesma estrutura de pastas; sem migration). |
| `notas_fiscais.sql` | Criação da tabela `notas_fiscais` (variante SQLite para o app e variante PostgreSQL/MySQL comentada), índices, exemplos e consultas úteis. |
| `notas-fiscais-integracao.md` | Este guia. |

## Integração no APP REAL (NEGRETS-v1.9.9.11.zip)

O módulo foi integrado direto no `site/app.html` seguindo a arquitetura do app. Pontos alterados (para revisão/merge):

| Onde | O que |
| --- | --- |
| Menu `.menuProf` | Botão `.mp-it` `data-act="goNotas"` entre Financeiro e Clientes |
| `<section class="tab" id="notas">` | Nova tela: busca (`#nfQ`), filtro de data (`#nfData`), contador, lista (`#nfList`), botão ＋ (nota manual) |
| `goTab()` | `if(t==='notas')nfRender();` + `navMap.notas='mais'` (highlight no menu) |
| Estado | `DB.notas=[]` no objeto `DB` e na normalização do `load()` — viaja no backup/sync junto com o resto (o `save()` grava tudo) |
| `osCard()` | Botão no card: OS **PRONTO/ENTREGUE** → `NOTA FISCAL` (dourado, `data-act="nfGerar"`) ou `NOTA Nº X ✓` se já vinculada (`data-act="nfDet"`); outras statuses não mostram nada |
| Modais | `#mNf` (gerar/nova) e `#mNfDet` (detalhe), padrão `.mask/.sheet/.fld` do app |
| Cases no switch | `goNotas, nfNew, nfGerar, nfSave, nfDet, nfCopy` |
| Funções | bloco `NOTA FISCAL MANUAL (v1.9.9.11)`: `nfByOs, nfGerar, nfNew, nfSaveNow, nfDet, nfCopy, nfRender` (usam `norm/uid/money/esc/copy/mopen/mclose/toast` já existentes) |
| CSS | badge `.st-produto` (dourado) ao lado dos `.st-*` existentes |

Comportamento: o formulário pré-preenche **CPF direto do cadastro do cliente** (com fallback para o `o.cpf` da OS), descrição dos serviços e valor total da OS. Salvar faz `save()` (persistência + sincronização) e atualiza o card da OS com o chip `NOTA Nº X ✓`. Notas são guardadas em `DB.notas` com: `id, osId, cliId, cliente, cpfCnpj, num, tipo, desc, valor, data, criado` — mapeamento direto para a tabela `notas_fiscais` do SQL (`os_id, cliente_id, numero_nota, tipo, descricao, valor, cpf_cnpj_cliente, data_emissao, criado_em`).

Testado no navegador: botão só em PRONTO/ENTREGUE, prefill correto, salvar vincula à OS/cliente e persiste no localStorage, lista + busca + filtro de data + detalhe + nota manual, sem overflow no 375px.

## O que foi implementado (teste abrindo a demonstração na página)

1. **Menu lateral** — novo item "Notas Fiscais" entre "Financeiro" e "Clientes", com ícone de documento.
2. **Detalhes da OS** — clicar em qualquer card da lista de OS abre a tela de detalhes. Quando o status é **PRONTO** ou **ENTREGUE**, aparece o botão dourado **GERAR NOTA FISCAL**. O fluxo da OS não mudou: o botão só foi adicionado.
3. **Formulário** — abre preenchido com cliente, descrição e valor da OS (editáveis), CPF/CNPJ opcional, tipo Serviço (NFS-e) / Produto (NF-e), data de hoje. Abaixo, a ajuda "1. Copie os dados acima. 2. Emita a nota no site da sua prefeitura. 3. Volte aqui e digite o número da nota abaixo." + botão **COPIAR DADOS**. Depois, o campo **Número da Nota Fiscal** e o botão **SALVAR NOTA**, que vincula a nota à OS e ao cliente (chip verde "✓ NOTA Nº ... VINCULADA" na OS).
4. **Lista "Notas Fiscais"** — colunas Nº da Nota, Data, Cliente, Descrição, Valor, Tipo, OS vinculada; busca por cliente ou número; filtro por data de emissão; clique na nota abre os detalhes (com "VER OS"); botão **＋ NOVA NOTA MANUAL** para nota sem OS.

## Onde está o código no HTML (para portar ao app real)

Dentro do `<script>` no fim do arquivo, procure os marcadores:

- `/* ═══ NOTA FISCAL MANUAL — 100% manual, sem API/SEFAZ/certificado ═══ */` — modelo de dados e funções: `nfAll / nfUpsert / nfByOs / nfFind / nfRender / osDetOpen / nfOpenOs / nfOpenManual / nfSave / nfDetOpen / nfCopyNote`. No protótipo, a persistência usa `localStorage` (chave `negrets_notas_fiscais_v1`) com **as mesmas colunas da tabela SQL** — ao portar, troque `nfAll/nfStore` por chamadas ao backend/app.
- `/* ══ NOTAS FISCAIS — interações ══ */` — ligação dos botões e inputs.
- Roteiro da animação: cenas com `id:'nf'` (podem ser removidas sem afetar o módulo).

## Mapeamento protótipo → banco real

| Protótipo (localStorage) | Tabela `notas_fiscais` |
| --- | --- |
| `id` | `id` |
| `os_id` (ex.: 'NEG-2026-012') | `os_id` (TEXT; nulo na nota manual) |
| `cliente` (nome) | resolva para `cliente_id` no cadastro de Clientes |
| `numero_nota` | `numero_nota` (TEXT — pode ter zeros à esquerda) |
| `tipo` `'servico'/'produto'` | `tipo` (CHECK 'servico'/'produto') |
| `descricao`, `valor`, `cpf_cnpj_cliente`, `data_emissao`, `criado_em` | iguais |

## API sugerida para o backend real (4 endpoints, todos CRUD simples)

- `GET  /api/notas-fiscais?q=&data=` — lista com busca (cliente/número) e filtro de data
- `POST /api/notas-fiscais` — salva (validar: numero_nota, cliente_id, valor > 0, tipo)
- `GET  /api/notas-fiscais/:id` — detalhe
- `GET  /api/os/:id/nota` — nota vinculada a uma OS (para o botão dentro da OS)

Nenhum endpoint conversa com SEFAZ/prefeitura. A validação do número é apenas "não vazio"; a conferência com a prefeitura continua sendo manual, como pedido.

## Regras respeitadas

- Não altera o fluxo atual da OS — só adiciona o botão (visível apenas em PRONTO/ENTREGUE).
- Não emite nota automaticamente, não pede certificado digital, não integra com nada externo.
- Visual igual ao sistema: fundo escuro, dourado, cards arredondados, badges de status; responsivo (no celular a lista vira cards com rótulos).
