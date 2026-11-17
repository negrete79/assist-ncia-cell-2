# NEGRETS — Sistema Comercial (Licenças + Mercado Pago)

Pacote completo do sistema NEGRET'S com a camada comercial adicionada:
painel administrativo de licenças, teste grátis de 30 dias por loja e
ativação por Pix (Mercado Pago) ou por chave de ativação.

O sistema original (HTML/JS do sistema de ordens de serviço, estoque,
caixa e clientes) permanece **intacto** — a camada de licença foi
adicionada por fora, sem alterar nenhuma função existente.

---

## 1. Estrutura do pacote

| Pasta / arquivo | O que é |
|---|---|
| `app-source/app-original.html` | Sistema original NEGRET'S (fonte intacta, nunca alterada) |
| `public/app.html` | Sistema original + 1 linha que carrega a porta de licença (`lic-gate.js`) |
| `public/lic-gate.js` | Porta de licença no navegador (banner de teste, selo "SISTEMA ATIVO", tela de bloqueio, Pix, guia de instalação) |
| `public/track.html`, `offline.html`, `manifest.json`, `sw.js`, ícones | Recursos estáticos (rastreio de cliente, PWA) |
| `src/` | Código Next.js: portal, painel admin e APIs de licença |
| `prisma/schema.prisma` | Banco de dados (SQLite): lojas, pagamentos, chaves, configurações, eventos |
| `db/custom.db` | Banco já criado e vazio (só com as configurações iniciais) |
| `scripts/inject-gate.mjs` | Regenera `public/app.html` a partir de `app-original.html` |
| `.env` | Configuração do caminho do banco de dados |

## 2. Requisitos

- Node.js 20 ou superior (ou Bun 1.1+)
- npm (já vem com o Node)

## 3. Instalação

```bash
# 1. Descompacte e entre na pasta
# 2. Ajuste o banco de dados no arquivo .env
#    Recomendado: caminho absoluto da pasta db no seu servidor, por exemplo:
#    DATABASE_URL=file:/home/usuario/negrets/db/custom.db
#    (o pacote já vem com um caminho relativo que normalmente funciona)

# 3. Instale as dependências
npm install

# 4. Gere o cliente do banco (o arquivo db/custom.db já vem pronto)
npx prisma generate

# 5. Rode em modo de desenvolvimento
npm run dev
# → abra http://localhost:3000
```

### Produção

```bash
npm run build
npm run start          # usa Bun; se preferir Node puro:
node .next/standalone/server.js
```

## 4. Endereços do sistema

| Endereço | O que é |
|---|---|
| `/` | Portal de entrada (abrir sistema / painel administrativo) |
| `/app.html` | Sistema NEGRET'S completo com a camada de licença |
| `/#/admin` | Painel administrativo |
| `/track.html` | Página pública de rastreio do cliente |

**Senha inicial do painel:** `Negrets@2026`
Troque em **Painel → Configurações → Alterar senha** no primeiro uso.

## 5. Teste grátis e bloqueio

- Cada loja (identificada por dispositivo + WhatsApp) ganha **30 dias grátis**.
- Limpar o cache/trocar de navegador **não renova** o teste — a contagem fica no servidor.
- Vencido o prazo, o sistema exibe a tela de bloqueio com as opções de pagamento
  (os dados continuam salvos, nada é perdido).
- Há tolerância de 72 h offline para lojas já licenciadas.

### Selo "SISTEMA ATIVO" (componente dourado `.seloLic`)

Com a licença paga e em dia, um **selo dourado** aparece em quatro lugares:

1. **No app, no topo — ao lado de NEGRET'S** (com o ícone do plano);
2. **Em Configurações** (dentro do app, logo abaixo do título);
3. **No rastreio do cliente** (`track.html`), abaixo de "ACOMPANHE SEU
   SERVIÇO AO VIVO" e acima da OS — o selo viaja dentro do status da OS
   (`snap.lic = "chave|texto"`);
4. **No painel da Licenciadora**: nos cards de **LOJAS** e nas linhas de
   **PRÓXIMOS VENCIMENTOS do DASHBOARD** (💎 licença · 💎 TRIAL · 🚫 vencida).

Estilo único: borda `1px rgba(212,175,55,.5)`, fundo `rgba(212,175,55,.12)`,
cor `#d4af37`, `border-radius 99px`, fonte 10px, `letter-spacing .16em`.

O texto mostra **o plano exatamente como concedido no painel**:

| Plano no painel | Selo |
|---|---|
| 30 dias | 🔵 **PLANO 30 DIAS** |
| 60 dias | 🟣 **PLANO 60 DIAS** |
| 90 dias | 🟠 **PLANO 90 DIAS** |
| 365 dias / 1 ano | ⬛ **PLANO 1 ANO** |
| Vitalício | 👑 **VITALÍCIA** |
| Pix mensal | 🔁 **MENSAL** |

Cada plano mostra também **até dd/mm/aaaa (dias restantes)**. Mudou o plano
no painel (30 → 60 → 90 → 1 ano → vitalício)? O aparelho re-sincroniza a
cada **5 minutos** (e ao voltar para a aba) e o selo **troca de texto
sozinho, sem recarregar** — o gate dispara o evento `negrets-lic` e o app
repinta. O selo é **permanente** (não existe botão ×). Usuários em teste
gratuito não veem o selo no app (continuam com o banner de dias restantes):
**o selo só aparece com licença ativa** — no painel da Licenciadora, trials
aparecem como 💎 TRIAL porque lá é informação administrativa.

**No rastreio do cliente também:** o selo acompanha cada status enviado
para a nuvem, então quem abre o link/QR do rastreio (`track.html`) vê o
mesmo selo do plano no topo da página — o cliente sabe que o sistema da
loja está ativo. Sem licença ativa, a página do cliente fica sem selo
(nunca mostra banner de teste nem tela de bloqueio).

### Botão "SAIR" na tela do Pix (bloqueio/assinatura)

A tela que mostra o QR do Pix agora tem um botão **SAIR** no rodapé:

- **Teste ainda rodando** (lojista abriu "ATIVAR AGORA" só para olhar):
  o botão aparece como **SAIR — VOLTAR AO SISTEMA** e fecha a tela de
  pagamento, voltando ao app normalmente (o banner continua lá).
- **Teste vencido / mensalidade pendente**: o botão **SAIR** fecha a aba
  do navegador; se o navegador não permitir, mostra a mensagem
  "VOCÊ JÁ PODE FECHAR ESTA ABA" com a opção de voltar ao pagamento.
  O sistema **continua bloqueado** — nada do app é exposto.

### Botão "Instalar app"

O botão flutuante "Instalar app" instala o sistema como aplicativo
(ícone na tela inicial / área de trabalho, tela cheia):

- **Chrome/Edge** (via `https://` ou `localhost`): abre o diálogo nativo de instalação.
- **iPhone/iPad, acesso por `http://IP:porta` ou Firefox**: o botão abre um
  **guia de instalação** com o passo a passo do navegador em uso
  (ex.: no iPhone, Compartilhar → "Adicionar à Tela de Início").
- Quem já acessa pelo atalho instalado não vê o botão (já está instalado).

## 6. Receber pagamentos de verdade (Mercado Pago)

Sem token configurado o sistema roda em **modo demonstração**
(QR de teste + botão "simular pagamento").

Para Pix real:

1. Copie o **token de produção** do Mercado Pago (começa com `APP_USR-`).
2. No painel: **Configurações → Mercado Pago** → cole o token → salvar
   (o token é validado e guardado criptografado).
3. Registre no painel do Mercado Pago a URL de webhook exibida na tela:
   `https://SEU-DOMINIO/api/webhooks/mercadopago`
   (eventos de pagamento).

Para testar antes, use um token `TEST-` (sandbox).

## 7. Formas de ativação

- **Pix mensal** — o cliente paga R$ 147/mês (valor editável nas configurações);
  aprovado o pagamento, os dias são lançados automaticamente.
- **Chave de ativação** — gere chaves no painel (formato `NEG-XXXX-XXXX-XXXX`)
  e entregue ao cliente; ele digita a chave na tela de bloqueio.
- **Ativação manual** — no painel, em *Lojas*, adicione 30 / 60 / 90 / 365 dias
  ou vitalício (os dias somam ao saldo restante).

## 8. Manutenção

- **Editou o sistema original?** Coloque o novo HTML em
  `app-source/app-original.html` e rode:
  ```bash
  node scripts/inject-gate.mjs
  ```
  Isso regenera `public/app.html` com a porta de licença (uma única linha adicionada).
- **Backup:** basta copiar o arquivo `db/custom.db` (contém tudo: lojas,
  pagamentos, chaves e configurações).

## 9. Atualização na Vercel — selo nas Configurações e painel no celular

Se no site publicado ainda aparece "LICENÇA ATIVADA • VITALÍCIA" travado, ou
o header do painel continua embolado com o EXCLUIR cortado no celular, a
Vercel está rodando **arquivos antigos**. Checklist de atualização:

1. **Suba os arquivos desta versão e faça o deploy de novo:**
   - `public/app.html` — SEM selo no topo (cabeça do app fica só com
     NEGRET'S) e com o selo dentro de **Configurações**; carrega
     `lic-gate.js?v=9`;
   - `public/lic-gate.js` (v1.7) — única fonte do selo
     (`window.NEGRETS_SELO()`), espelha o painel e remove automaticamente
     o bloco manual antigo "SELO LICENÇA - DINÂMICO" (texto fixo
     LICENÇA ATIVADA • VITALÍCIA do HTML original) em tempo de execução;
   - `public/track.html` — selo no rastreio (só com licença paga);
   - `src/components/admin/lojas.tsx` e `admin-app.tsx` — header e linha de
     botões do painel (exigem **build novo** do Next: `npm run build`);
   - `scripts/inject-gate.mjs` — versão do gate atualizada para `?v=9`.
2. **Confira no ar** (abra no navegador do computador):
   - `https://SEU-DOMINIO/lic-gate.js?v=9` → o texto deve conter
     `NEGRETS_SELO` e `scrubLegacySelo`;
   - `https://SEU-DOMINIO/app.html` → o código-fonte NÃO deve conter
     `LICENÇA ATIVADA • VITALÍCIA`, `seloLicenca` nem `seloLicTop`.
3. **No celular, force a atualização:** Chrome → ⋮ → *Configurações do site* →
   *Limpar dados* (ou reabra em aba nova). O app baixa o `?v=9` fresco.
4. **O selo fica SÓ nas Configurações e espelha o painel, sem bypass de
   dono/master (nem o dono tem):**
   - painel TRIAL 30 dias → `💎 TRIAL · 30 dias · até 17/12/2026`;
   - painel 30/60/90 dias → `🔵/🟣/🟠 PLANO 30/60/90 DIAS ATIVADO · vence em
     <data> (restam X dias)`;
   - painel 1 ANO → `⬛ PLANO 1 ANO ATIVADO · vence em <data>`;
   - painel VITALÍCIO → `👑 VITALÍCIA ATIVADA · sem data de vencimento`;
   - licença bloqueada/vencida → selo some (a tela de bloqueio assume).
   Muda sozinho: o gate ressincroniza a cada 5 min, ao voltar a conexão e ao
   reabrir o app — sem subir arquivo de novo. No rastreio do cliente o selo
   só aparece com licença paga (TRIAL nunca vai para o cliente).
   Detalhe: ativar uma loja **já ativa prorroga** a partir do vencimento
   atual (renovação soma; só a primeira ativação parte de hoje).
5. **Teste rápido:** no computador, F12 → Console dentro do app:
   `window.NEGRETS_LICENSE()?.mode` → `"trial"` ou `"licensed"`; e
   `window.NEGRETS_SELO()` → o texto exato que o selo está mostrando.

## 10. MIGRAÇÃO PARA POSTGRES (NEON) — conserto definitivo das licenças

O banco atual é SQLite num disco temporário da Vercel: cada instância tem sua
própria cópia e cada deploy zera tudo. Já causou 3 sintomas — dados apagados
no redeploy, loja fantasma e **painel mostrando 30 dias enquanto o app mostra
VITALÍCIO** (cada um leu uma instância diferente). Nenhum ajuste de código
resolve; a solução é migrar para o Postgres gerenciado do Neon (grátis).

O kit está pronto: `prisma/schema.postgres.prisma` (no projeto) +
`vercel.json` + passo a passo completo em `migracao-postgres/LEIA-ME-MIGRACAO.md`.
Resumo: criar o banco no Neon → colar a connection string em
`DATABASE_URL` na Vercel → copiar o `vercel.json` do kit para a raiz →
deploy completo → reativar as lojas **uma** última vez. A partir daí painel e
app sempre mostram a mesma coisa, e os dados sobrevivem a qualquer deploy.
