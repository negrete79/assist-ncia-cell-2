# NEGRETS — Sistema Comercial (Licenças + Mercado Pago)

Pacote completo do sistema NEGRET'S com a camada comercial adicionada:
painel administrativo de licenças, teste grátis de 30 dias por loja e
ativação **exclusivamente por Pix dinâmico** (Mercado Pago), aprovado
automaticamente pelo webhook — sem chave de ativação e sem ativação
manual no painel (removidos na v1.8).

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
| `scripts/` | Ferramentas do projeto: `vercel-build.sh` (build da Vercel), `inject-gate.mjs` (regenera `public/app.html`), `sync-from-app.mjs` (sincroniza a fonte oficial com o app atual), utilitários e testes |
| `app-source/app-original.html` | Fonte oficial do app da loja, SEM a linha do gate — o `public/app.html` é gerado dela + 1 linha. Mantenha sempre sincronizada (`node scripts/sync-from-app.mjs`) |
| `vercel.json` | Aponta o build da Vercel para `scripts/vercel-build.sh` |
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

## 7. Forma de ativação (única: Pix dinâmico)

- **Pix mensal** — o cliente paga R$ 147/mês (valor editável nas configurações);
  aprovado o pagamento (webhook do Mercado Pago), os dias são lançados
  automaticamente e o app libera na hora. Cada pagamento aprovado soma
  +30 dias ao vencimento atual.
- **Não existe mais** chave de ativação (`NEG-XXXX`) nem botão ATIVAR no
  painel — removidos na v1.8 (gate `?v=10`): a rota `/api/lic/redeem`,
  a `/api/admin/keys`, a aba CHAVES e a ação `activate` do PATCH foram
  apagadas do código. Bloqueio/desbloqueio, edição e exclusão continuam
  no painel.
- **Reativação por WhatsApp (v1.9, gate `?v=12`)** — quem está bloqueado vê
  a tela "ACESSO SUSPENSO" com botão `💬 REATIVAR VIA WHATSAPP`, que abre o
  chat do suporte com a mensagem pronta: **nome da loja + código de licença
  (NEG-XXXX) + DID do aparelho**. O número do suporte fica em
  **PAINEL → CONFIGURAÇÕES → COBRANÇA → WHATSAPP DE SUPORTE** (padrão
  `5531982517147`); a mensagem vai para o cliente identificando a loja
  automaticamente.

### 7.1 Dinheiro: mensalidade × vendas da loja (SEPARADOS — v1.9.1)

- **Mensalidade do app** — gerada com o token do LICENCIADOR
  (`/api/lic/pay`, token salvo no painel). Esse dinheiro é do revendedor.
- **Vendas da loja** (caixa, OS e bancada) — o dinheiro cai SEMPRE na conta
  do LOJISTA: ele configura a própria chave em **Configurações → PIX —
  CHAVE REAL** (QR estático padrão Banco Central, recebimento confirmado
  manualmente) ou o próprio token MP em **Pix Automático** (QR dinâmico
  com baixa automática). Antes disso o botão de Pix avisa "Configure a
  chave Pix: Mais → Configurações → Pix".
- O `/api/pix` (vendas) só aceita o token enviado pelo aparelho da loja —
  o fallback para o `MP_ACCESS_TOKEN` do servidor foi **removido**, para o
  dinheiro de venda nunca cair na conta de quem revende o app. Testado:
  venda sem token próprio → 0 chamadas ao servidor e QR com a chave da
  loja; `/api/pix` sem token → HTTP 400.
- **Trava no servidor (v1.9.1)**: se o aparelho da loja mandar o token do
  LICENCIADOR (o mesmo da mensalidade — ex.: revendedor salvou o token DELE
  no celular do cliente) ou o `MP_ACCESS_TOKEN` do ambiente, `/api/pix`
  responde **HTTP 403** e o app cai no QR estático da chave da loja. Vale
  até para aparelhos que ainda estejam com o app.html antigo em cache.
  **Para subir esta parte é obrigatório `npm run build`** (mudou rota de
  servidor) — subir só o HTML não ativa a trava.
- **Interface (v1.9.2)**: o modal de Pix nunca fica preso em "GERANDO
  QR...". Sem token e sem chave, o modal nem abre — aparece o aviso
  "Configure a chave Pix da loja: Mais → Configurações → PIX — CHAVE
  REAL". Token negado pelo servidor ou servidor demorar mais de 12s? Cai
  no QR estático na hora; se o token for do licenciador, o aviso diz o
  motivo. **Esta parte sobe só o `public/app.html`** (não precisa build).
- **Diagnóstico do token (v1.9.4)**: quando o QR dinâmico falha, o aviso
  mostra O MOTIVO: "O Mercado Pago RECUSOU o token salvo: (detalhe do
  MP)…" (token incompleto/expirado/TEST-), "token do LICENCIADOR…"
  (token da mensalidade num aparelho de loja) ou "servidor não
  respondeu…". Checklist do lojista: 1) em Configurações → Pix
  Automático, a linha embaixo do campo tem que dizer "✔ Token salvo";
  2) o token tem que começar com APP_USR- (TEST- só funciona em teste);
  3) copiar o token COMPLETO, sem espaços; 4) depois de salvar, apertar
  TESTAR PIX — apareceu QR DINÂMICO = token ok; apareceu o QR da chave =
  token recusado, copiar de novo. Cadastrar a chave Pix garante que a
  venda nunca para enquanto o token não estiver certo.
- **Resumo do modelo**: lojista SEM conta no Mercado Pago → usa a própria
  chave Pix (QR estático, dinheiro cai na conta dele, confirmação
  manual). Lojista COM conta no Mercado Pago → salva o token DELE
  (Configurações → Pix Automático) e ganha QR dinâmico com baixa
  automática, caindo na conta DELE. O token do revendedor só serve para
  a mensalidade (painel), nunca para venda de loja.

### 7.2 Imagem no produto (v1.9.3)

- No cadastro do produto (**ESTOQUE → + NOVO PRODUTO / EDITAR**) apareceu
  a seção **IMAGEM DO PRODUTO**, com duas formas:
  1. **Link PNG/JPG** — cole a URL direta da imagem (que comece com
     `https://` e de preferência termine em `.png`, `.jpg` ou `.jpeg`).
     Links de página (Google Fotos, WhatsApp, site de anúncio) não abrem.
  2. **Puxar do dispositivo** — botão que abre a galeria/câmera do
     celular. A foto é **reduzida automaticamente** para até 360px em
     JPEG (~15–40 KB) para não encher a memória do aparelho.
- A prévia aparece na hora no cadastro; removendo com **REMOVER**.
- No card do produto no ESTOQUE a foto aparece como banner; se um link
  quebrar um dia, o card simplesmente oculta a imagem (nada quebra).
- O campo novo no cadastro é `img` (URL ou dataURL) e o `save()` agora
  avisa se a memória do aparelho encher (raro: precisaria de ~100 fotos).
- Sobem apenas `public/app.html` nesta parte — não precisa `npm run build`.

### 7.3 Catálogo visual com zoom (v1.9.5)

- **Descrição do produto**: campo novo no cadastro (opcional). Aparece no
  card do ESTOQUE e no catálogo, e entra na busca (nome, código, descrição).
- **CATÁLOGO COM FOTOS no CAIXA (PDV)** — botão abaixo da lupa. Abre um
  modal em grade com foto, nome, descrição, preço e estoque de cada
  produto. **Toque no produto → vai pro carrinho** (mantém o catálogo
  aberto pra lançar vários; sem estoque, avisa). **Toque na FOTO →
  zoom**: a imagem abre grande; toque de novo nela para ampliar 2x mais.
- **CATÁLOGO na OS** — dentro da OS (EDITAR), ao lado de "+ ADD" das
  peças. Mesma grade; **toque na peça → lança 1 un. na OS e dá baixa no
  estoque** na hora. Toque na foto amplia igual.
- A foto no card do ESTOQUE também abre o zoom ao toque.
- Produtos sem foto aparecem com o quadro "SEM FOTO" (e sem estoque,
  esmaecidos). Funciona igual no celular e no desktop.

## 8. Manutenção

- **Editou o sistema original?** Coloque o novo HTML em
  `app-source/app-original.html` e rode:
  ```bash
  node scripts/inject-gate.mjs
  ```
  Isso regenera `public/app.html` com a porta de licença (uma única linha adicionada).
- **Backup:** basta copiar o arquivo `db/custom.db` (contém tudo: lojas,
  pagamentos e configurações).

## 9. Atualização na Vercel — selo nas Configurações e painel no celular

**Selo NEGRET'S no painel (v1.9.7)**: no topo do PAINEL ficou o banner de
licença — **"✔ Licença ativa — X dias restantes até DD/MM" + botão
GERENCIAR** (verde; no trial fica âmbar "💎 Teste gratuito", e vermelho
quando faltam 5 dias ou menos). O GERENCIAR abre o modal **"Licença do
NEGRET'S"**: caixa de status, selão verde **"✔ ATIVO ATÉ 16/12"** com o
nome da loja embaixo, botão **VERIFICAR AGORA** (sync manual com a
licenciadora — `window.NEGRETS_SYNC()`), **ATIVAR AGORA — R$ 147** no
trial e o botão **PAGUEI E NÃO ATIVOU? AJUDA** com o passo a passo. O
lic-gate passa a expor `window.NEGRETS_SYNC` e `window.NEGRETS_ATIVAR`;
o julgamento continua 100% no painel. O selo dourado nas Configurações
continua como estava. Subir `public/app.html` + `public/lic-gate.js`
(sem build).

Se no site publicado ainda aparece "LICENÇA ATIVADA • VITALÍCIA" travado, ou
o header do painel continua embolado com o EXCLUIR cortado no celular, a
Vercel está rodando **arquivos antigos**. Checklist de atualização:

1. **Suba os arquivos desta versão e faça o deploy de novo:**
   - `public/app.html` — SEM selo no topo (cabeça do app fica só com
     NEGRET'S) e com o selo dentro de **Configurações**; carrega
     `lic-gate.js?v=12`;
   - `public/lic-gate.js` (v1.8) — única fonte do selo
     (`window.NEGRETS_SELO()`), espelha o painel, remove o bloco manual
     antigo do HTML original e **não tem mais botão de chave** na tela do
     Pix (só QR + copia-e-cola + JÁ PAGUEI);
   - `public/track.html` — selo no rastreio (só com licença paga);
   - `src/components/admin/lojas.tsx` e `admin-app.tsx` — header do painel,
     **sem botão ATIVAR e sem aba CHAVES** (exigem **build novo** do Next:
     `npm run build`);
   - `src/app/api/admin/stores/[id]/route.ts` — PATCH sem a ação `activate`;
   - **arquivos APAGADOS** (não devem existir no deploy):
     `src/app/api/lic/redeem/`, `src/app/api/admin/keys/`,
     `src/components/admin/chaves.tsx`;
   - `scripts/inject-gate.mjs` — versão do gate atualizada para `?v=12`.
2. **Confira no ar** (abra no navegador do computador):
   - `https://SEU-DOMINIO/lic-gate.js?v=12` → deve conter `NEGRETS_SELO`
     e NÃO conter `TENHO UMA CHAVE`;
   - `https://SEU-DOMINIO/api/lic/redeem` → deve dar **404**;
   - `https://SEU-DOMINIO/app.html` → o código-fonte NÃO deve conter
     `LICENÇA ATIVADA • VITALÍCIA`, `seloLicenca` nem `seloLicTop`.
3. **No celular, force a atualização:** Chrome → ⋮ → *Configurações do site* →
   *Limpar dados* (ou reabra em aba nova). O app baixa o `?v=12` fresco.
4. **O selo fica SÓ nas Configurações e espelha o servidor, sem bypass de
   dono/master (nem o dono tem):**
   - trial rodando → `💎 TRIAL · X dias · até <data>`;
   - licença paga (Pix aprovado ou legado) → **`ATIVADO ✅`** — só isso,
     sem plano nem data de vencimento (v1.8.1; o detalhe fica no painel);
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

O kit está pronto e faz o trabalho sozinho no deploy: `vercel.json` (na raiz)
+ `scripts/vercel-build.sh` + `prisma/schema.postgres.prisma` (já inclui o
modelo `BackupLoja` do capítulo 11). O script detecta sozinho o tipo de
banco pela `DATABASE_URL`: se começar com `postgres`, gera o client
Postgres e cria/atualiza as tabelas no Neon no próprio deploy.

**Passo a passo definitivo (resolve o Erro 500 do painel administrativo):**

1. Criar a conta grátis em **neon.tech** → novo projeto → copiar a
   **connection string** (`postgresql://...`);
2. Na Vercel: **Settings → Environment Variables** → trocar/criar
   `DATABASE_URL` com essa string (marcar para Production, Preview e
   Development);
3. **Redeploy** (Deployments → Redeploy). O build detecta o Neon, cria as
   tabelas e sobe tudo — sem trocar código, sem comando manual;
4. Entrar no **painel administrativo** (o Erro 500 some — agora o login
   encontra o banco) e **reativar as lojas uma última vez** (o Neon começa
   vazio; as licenças de teste recomeçam de lá).

A partir daí painel e app sempre mostram a mesma coisa, os dados sobrevivem
a qualquer deploy e o **backup na nuvem (cap. 11) fica permanente**. Obs.: o
`db push` do build não usa `--accept-data-loss` — se um deploy falhar por
mudança de schema, o erro aparece no log do deploy em vez de apagar dados
sem avisar.

## 11. BACKUP NA NUVEM (v1.9.6) — "volta como era antes"

- Em **Configurações → BACKUP NA NUVEM** a loja define um **CÓDIGO DA LOJA**
  (4–24 letras/números, ex.: `NEGRETS-ELIAS`) e um **PIN de 4–8 dígitos**.
  - **SALVAR NA NUVEM**: manda o banco inteiro do aparelho (ordens, vendas,
    estoque, clientes, caixa, configurações — **com fotos**) para o
    servidor, na tabela `BackupLoja`. O PIN não fica salvo (só o hash
    SHA-256).
  - **RESTAURAR DA NUVEM**: pede a senha de administrador, baixa o backup
    que corresponde ao código + PIN e **troca os dados do aparelho pelo
    conteúdo da nuvem** — o app recarrega exatamente como estava no
    momento do backup. Casos de uso: troca de celular, celular perdido/
    roubado, dados apagados sem querer.
- **Aviso automático**: passou de 7 dias sem salvar, o painel lembra.
- Limites: 6 MB por backup (cobre uma loja com centenas de fotos);
  PIN errado é recusado; cada novo SAVE substitui o anterior (é o
  "estado atual" da loja, não histórico de versões — para histórico,
  use também o EXPORTAR/IMPORTAR local).
- **Onde os dados ficam**: na mesma database da licenciadora. Em
  **desenvolvimento local** já funciona (SQLite). **Na Vercel, só fica
  permanente depois da migração do capítulo 10** (Neon, grátis) — antes
  disso a API responde "Servidor de backup indisponível".
- Subir esta parte: `public/app.html` + `src/app/api/backup/route.ts` +
  `prisma/schema.prisma` → **requer `npm run build`** (mudou rota de
  servidor) e `npx prisma db push` no banco (aditivo, não apaga nada).
- Testado de ponta a ponta: salvar → bagunçar os dados locais →
  restaurar → recarregar → tudo idêntico ao momento do backup.

## 12. GERADOR DE GARANTIA (v1.9.8) — certificado A4 puxando a OS/venda

- **Dois pontos de entrada** (nada nas Configurações mudou):
  - Lista de OS → botão **🏆 GARANTIA** em cada ordem;
  - Comprovante da venda → botão **🏆 GERAR GARANTIA DO PRODUTO**.
- O modal **"Garantia — Certificado"** abre **já preenchido com os dados
  reais**: OS → nº, cliente, WhatsApp, aparelho (marca+modelo), IMEI,
  serviço, peça, valor, data e os dias de garantia do campo da própria
  OS; venda → nº (VD-xxxx ou nº da OS de origem), cliente, produto(s),
  quantidade e total. Tudo segue editável antes de gerar. O tipo
  SERVIÇO/OS ↔ VENDA/PRODUTO alterna os campos.
- Certificado A4 com cabeçalho da loja (usa nome, WhatsApp, endereço e
  CNPJ **das Configurações existentes**), termos próprios por tipo,
  QR Code de validação (api.qrserver.com), assinatura do cliente e
  rodapé. Pré-visualização com scroll horizontal no celular e escala
  reduzida.
- **Visualizar** (modal de preview) → **IMPRIMIR / SALVAR PDF**
  (window.print, só o certificado na folha) e **BAIXAR PDF + ENVIAR NO
  WHATSAPP** (html2pdf do CDN: compartilha o PDF direto no celular se
  o navegador permitir; senão baixa o arquivo e abre o WhatsApp com a
  mensagem pronta — a biblioteca precisa de internet; offline, use
  IMPRIMIR).
- Subir esta parte: **só `public/app.html`** (sem build, sem servidor).
- **Puxa o cadastro completo do cliente (v1.9.8.1)**: na OS, se o cliente
  estiver no cadastro, o certificado usa o nome e o telefone ATUALIZADOS
  do cadastro (fallback: dados digitados na OS); na venda, o WhatsApp é
  encontrado pelo nome do cliente no cadastro — campo preenchido
  automaticamente mesmo quando a venda só guardou o nome.
- **Olho dos campos de senha reposicionado (v1.9.8.1)**: sumiu a caixa
  que ficava torta na borda do input (ACESSO RESTRITO, nova senha nas
  Configurações) — agora é o ícone puro, centrado no campo, cor
  discreta.
- **PDF de 1 página só (v1.9.8.2)**: o PDF saía com páginas em branco
  (e no celular, só o cabeçalho renderizado). Três correções: o
  html2pdf agora captura o **próprio A4** (não o embrulho div), o
  `min-height:297mm` vira `auto` na hora de gerar (era ele que
  transbordava 1 pixel e criava a página em branco) e o `scrollY:0`
  corrige o celular (sem isso o html2canvas deixava em branco tudo
  abaixo da dobra da tela). Compressão ligada: PDF ~300KB, leve pro
  WhatsApp. IMPRIMIR também sem página em branco.
- **Garantia da OS puxa tudo (v1.9.8.3)**: o prefill aceita os dois
  formatos de serviço e peça (texto antigo e objeto novo), junta VÁRIOS
  serviços na ordem marcada, mostra quantidades nas peças ("2x Tela
  Original") e continua priorizando o cadastro do cliente para nome e
  WhatsApp.
- **Digitar o nº da OS no modal puxa a OS (v1.9.8.4)**: no campo Nº DA
  OS da garantia, ao digitar o número (inteiro, colado, ou só o final —
  "002" — com ou sem pontuação), o app encontra a ordem e preenche
  cliente, WhatsApp, aparelho, IMEI, serviços, peças, valor, data e
  garantia sozinho, com o aviso "OS … carregada ✓". Se o número não
  existe, mantém o que já estava digitado.
- **QR que abre o WhatsApp da loja (v1.9.8.5)**: o QR do certificado
  agora guarda um LINK do WhatsApp da loja (o zap cadastrado nas
  Configurações) com a verificação pronta: "Validação de garantia —
  OS … | Cliente … | Válida até …". QR de link aparece de cara na
  câmera/Google Lens com botão ABRIR (QR de texto puro era o motivo de
  "não mostrar nada"). Sem zap cadastrado, cai para o texto simples.
  Decodificado e conferido no teste.
- **Preço da mensalidade chega no app (v1.9.8.6)**: o valor editado no
  painel admin (CONFIGURAÇÕES → Mensalidade) agora aparece de verdade
  no app da loja — o botão "ATIVAR AGORA" e a tela de bloqueio mostram
  o preço do servidor. Antes o painel salvava, mas o app continuava
  mostrando R$ 147 fixo (o lic-gate nunca lia o valor do painel).
- **Banner de promoção — todas as lojas (v1.9.8.6)**: no painel admin,
  CONFIGURAÇÕES → BANNER DE PROMOÇÃO: liga/desliga, título, mensagem e
  atalhos prontos (BLACK FRIDAY, BAIXOU OS PREÇOS, SORTEIO). Salvo o
  banner, o cartaz dourado animado aparece no topo do PAINEL DO DIA de
  todas as lojas — visível pro cliente no balcão. Desligou, some em
  todo lugar.
- **Gerenciador de banners com imagem (v1.9.8.8)**: a seção virou uma
  LISTA — ADICIONAR BANNER, EDITAR, EXCLUIR (confirma em 2 toques) e
  LIGAR/DESLIGAR por banner, até 12 cartazes no ar ao mesmo tempo
  (aparecem empilhados no painel das lojas). Cada banner aceita
  IMAGEM PNG (ou JPG): escolhe o arquivo, o sistema redimensiona pra
  800px de largura, mostra a prévia e o cartaz entra com a imagem +
  título/mensagem por cima. Sem imagem, continua o cartaz dourado de
  texto. Banners antigos de lojas sem atualização continuam vendo o
  1º banner ativo (compatibilidade automática).
- **Pasta scripts atualizada p/ deploy (v1.9.8.9)**: o ZIP agora traz a
  `scripts/` completa — o Vercel executa `scripts/vercel-build.sh`
  (vercel.json) e sem ela o build quebra. E o risco silencioso foi
  resolvido: a fonte oficial `app-source/app-original.html` estava na
  versão antiga; se alguém rodasse `inject-gate.mjs`, o app publicado
  PERDERIA tudo que veio depois (banner, PDFs, selo, contratos…). Agora
  a fonte está sincronizada byte a byte com o app atual e entrou no
  ZIP, junto com um utilitário novo: depois de editar o
  `public/app.html` direto, rode `node scripts/sync-from-app.mjs` e
  depois `node scripts/inject-gate.mjs` — o regenerado sai idêntico.
  Também entraram no ZIP `prisma/schema.prisma`,
  `prisma/schema.postgres.prisma`, `vercel.json` e `package.json` pra o
  build do Vercel ser autossuficiente.
- **Link ao clicar + notificação no celular (v1.9.8.10)**: cada banner
  ganhou o campo LINK AO CLICAR (opcional) — o cartaz fica clicável no
  app da loja e abre o link (WhatsApp, Instagram, catálogo…). E o botão
  ✓ ENVIAR COMO NOTIFICAÇÃO TAMBÉM no formulário: ao salvar marcado, o
  aviso chega como notificação de verdade no celular das lojas (com o
  app fechado, ícone NEGRET'S), não só dentro do Painel do Dia. Na
  lista, o botão 🔔 NOTIFICAR reenvia qualquer banner quando quiser.
  Nas lojas, aparece o chip 🔔 RECEBER AVISOS DE PROMOÇÃO no painel —
  o dono da loja toca, permite e os avisos começam a chegar. Regra do
  iOS: iPhone só recebe com o app instalado na tela de início (limite
  do próprio iOS); Android recebe de boa. A infra é Web Push oficial
  (chaves VAPID geradas e guardadas no banco, tabela PushSub, rotas
  /api/lic/push/subscribe e /api/admin/push-broadcast, biblioteca
  web-push). O remetente foi verificado criptograficamente: a mesma
  chave pública que o navegador usa pra se inscrever assina o JWT — o
  Google aceita. Novo no ZIP: `public/sw.js` (recebe o push),
  package-lock.json e as duas rotas novas.
- **Correção do "Erro 500" ao notificar (v1.9.8.11)**: se o 🔔
  NOTIFICAR devolvia 500 no deploy da Vercel, era porque a rota não
  contava o que aconteceu — agora ela tem try/catch e mostra a causa
  REAL no aviso vermelho do painel (e no log da Vercel via
  console.error). O web-push saiu do bundle do Next e passa a carregar
  nativamente em runtime (serverExternalPackages no next.config.ts —
  entre no ZIP), e se o banco ainda não tiver a tabela PushSub a
  mensagem manda fazer um novo deploy pro build criar a tabela. Se
  mesmo assim aparecer erro, mande o print do aviso vermelho: agora ele
  diz o motivo exato.
- **WhatsApp do suporte na ajuda da licença (v1.9.8.11)**: o modal
  "LICENÇA DO NEGRET'S" → PAGUEI E NÃO ATIVOU? AJUDA agora traz o botão
  💬 CHAMAR O SUPORTE NO WHATSAPP — abre a conversa com a mensagem já
  pronta ("Paguei a licença e continua travado" + nome da loja do
  lojista). O número é o que você põe no painel em CONFIGURAÇÕES →
  WHATSAPP DE SUPORTE (padrão 5531982517147); o mesmo número já era
  usado no botão de reativação do bloqueio. Gate atualizado para
  `lic-gate.js?v=14` (cache dos aparelhos se renova sozinho).
- **Ativação manual por CHAVE (v1.9.8.12)**: a licença volta a ter
  ativação manual — agora por chave, sem depender de Pix nem de
  verificação remota. No painel: LICENCIADORA → LOJAS → 🔑 CHAVES DE
  ATIVAÇÃO MANUAL — escolhe a duração (30/90/180 dias, 1 ano ou
  vitalício), quantas chaves quer e uma anotação (ex: nome do cliente);
  copia a chave e manda pelo WhatsApp. No app: o lojista abre o modal
  de licença e digita em "TEM UMA CHAVE DE ATIVAÇÃO?" → 🔑 ATIVAR COM A
  CHAVE (o campo também aparece na tela de bloqueio, logo acima do
  Pix). Cada chave vale UM aparelho — reuso em outro aparelho é
  bloqueado, e a lista mostra quais já foram usadas e por qual loja.
  Arquivos novos: `src/app/api/lic/ativar-chave/route.ts` e
  `src/app/api/admin/keys/route.ts` (ambos no ZIP).
- **Correção do build quebrou na Vercel (v1.9.8.12b)**: o erro
  "Export SeloLic doesn't exist" aconteceu porque o ZIP anterior só
  levava o lojas.tsx, e o shared.tsx antigo do repositório não tinha
  esse componente. Agora o ZIP leva o painel admin INTEIRO e
  consistente: `shared.tsx`, `admin-app.tsx`, `pagamentos.tsx` (além de
  lojas.tsx e config.tsx que já iam). Regra daqui pra frente: **suba
  sempre o ZIP inteiro**, não arquivos soltos — os componentes admin se
  importam entre si, e um arquivo velho ao lado de um novo quebra o
  build. O build de produção foi revalidado (compila e a ativação por
  chave funciona) antes de enviar.
- **Rótulo "✦ PROMOÇÃO ✦" removido dos banners (v1.9.8.12c)**: cada
  slide do carrossel desenhava esse rótulo dourado por cima da imagem —
  como o banner já tem a arte própria, o rótulo foi removido (a anima-
  ção de brilho e o link do banner continuam). Se um banner tiver
  título/mensagem preenchidos no painel, eles continuam aparecendo.
- **Data de vencimento do trial se autorregenera (v1.9.8.12c)**: o
  servidor SEMPRE manda a data ("restam 30 dias até 25/12") — aparelhos
  que mostravam "TESTE ATÉ" sem data estavam com estado de cache antigo
  no localStorage. O gate agora descarta cache de trial sem data e nunca
  grava um estado desses: no primeiro sync (na abertura ou em até 5
  min) a data volta sozinha, sem reinstalar nada. E nenhum texto de
  licença mais desenha "até" pendurado sem data. Gate em `v=15`.
- **Selo dourado de vencimento no APP do cliente (v1.9.8.12d)**: a caixa
  de licença do topo agora é um selo dourado igual ao do painel, com a
  data completa — "💎 TRIAL · 7 dias · até 01/12/2026" (e "✔ ATIVO ·
  até …" quando licenciado). Fica vermelho quando faltam 5 dias ou
  menos.
- **Botão 🔑 ATIVAR por loja (v1.9.8.12d)**: em LOJAS, o botão ATIVAR
  fica entre EDITAR e BLOQUEAR. Ele abre o gerador de chave pra aquela
  loja (nota já preenchida com o nome), mostra a chave em destaque e tem
  "⧉ COPIAR" e "📱 MANDAR NO WHATSAPP" — a mensagem já sai pronta com a
  chave e o passo a passo do cliente (usa o WhatsApp cadastrado na loja).
- **Excluir chave gerada (v1.9.8.12d)**: cada chave LIVRE da lista tem
  botão EXCLUIR com confirmação — apaga a chave e ninguém pode mais
  usá-la. Chaves JÁ USADAS não excluem (ficam como histórico de
  auditoria). Nova rota no ZIP: nada muda de lista, é a mesma
  `src/app/api/admin/keys/route.ts` com DELETE.
- **Ícone de senha profissional (v1.9.8.12d)**: o "👁 MOSTRAR" com emoji
  virou um ícone de olho (lucide-react) discreto, alinhado ao layout.
- **BUG DO PLANO CORRIGIDO — vencimento não se perde mais (v1.9.9.1)**:
  ao recarregar (F5) ou tocar VERIFICAR AGORA, o plano ativo por chave
  virava "Plano vitalício" com vencimento e dias em branco. Causa: o
  servidor às vezes responde "licensed" SEM a data, o app substituía o
  estado inteiro e o fallback antigo tratava "licenciado sem data" como
  vitalício. Correção (só persistência, nada de layout/fluxo):
  1. A chave de ativação salva no aparelho: `negrets_plano` (ex.:
     "Chave — 30 dias"), `negrets_vencimento` (ISO, ex.: 2026-12-25) e
     `negrets_tipo` (ex.: chave_30_dias);
  2. Vitalício SÓ com tipo="vitalicio" explícito — nunca por ausência
     de data; sem data na resposta, o app MANTÉM a última data salva;
  3. Load da página, VERIFICAR AGORA e sync dos 5 min só LÊEM o que
     está salvo — nada sobrescreve/apaga o vencimento (dias restantes
     sempre recalculados por vencimento − hoje);
  4. Painel e Gerenciar Plano mostram sempre o mesmo valor.
  Testado de ponta a ponta com chave real de 30 dias: ativar → F5 ×3 →
  fechar e reabrir o app → VERIFICAR AGORA = "Chave — 30 dias /
  Vencimento: 25 Dez 2026 / 30 dias restantes" em todas as vezes.
  Arquivos: `public/lic-gate.js` (persistência + normalizeState) e
  `public/app.html` (fallback do Plano Atual).
- **LAYOUT NOVO — SÓ NAVEGAÇÃO, NADA DE LÓGICA (v1.9.9)**: mudança
  VISUAL em `public/app.html`, nenhuma função, cálculo, fluxo ou dado
  foi alterado:
  1. BARRA INFERIOR REMOVIDA (PAINEL/ORDENS/CAIXA/ESTOQUE/MAIS) — a
     tela expande, sem espaço vazio. A troca de tela continua sendo a
     mesma função `goTab()` de sempre;
  2. NAVEGAÇÃO = MENU LATERAL pelo ☰ no topo: Início, OS, Vendas · PDV,
     Financeiro, Clientes, Estoque, Relatórios, Cadastros,
     Configurações. Cada item só CHAMA a tela que já existia. Relatórios
     abre o Financeiro (onde vivem os gráficos e o PDF do mês); o item
     Cadastros ficou pra NÃO perder o acesso a equipe/fornecedores/
     serviços;
  3. BOTÃO ＋ FLUTUANTE (canto inferior direito) abre um menu rápido
     pequeno — "AÇÕES RÁPIDAS" — com SÓ duas ações: Nova OS e PDV ·
     Nova Venda. Tocar fora fecha. Não abre mais tela cheia;
  4. CARD DO PLANO discreto (topo da tela e dentro do menu): selo
     "✓ ATIVO · Plano ativo" (ou ◆ TRIAL · N dias), "Vencimento: 25 Dez
     2026" com a data real do servidor, e o link Gerenciar só sublinhado.
     O modal GERENCIAR PLANO mostra as linhas Plano atual, Vencimento,
     Dias restantes e Renovação automática (Não — manual), além de
     manter VERIFICAR AGORA, AJUDA e o campo de chave (funções intactas).
     Renovar agora = ATIVAR AGORA/RENOVAR AGORA (mesmo fluxo Pix de
     sempre);
  5. OS fica no menu lateral e abre a tela de Ordens com os MESMOS
     campos de sempre.
  NOTAS: "Cancelar plano" e "Data de ativação" NÃO entraram — não
  existe função de cancelamento no servidor nem data de ativação no
  estado da licença; exibir botão sem função seria quebrar a confiança.
  "Sair" também não existe (o app não tem logout). Testado em navegador
  real: todas as navegações e o fechar tocando-fora funcionam.
- **PDF do financeiro (v1.9.8.7)**: o FINANCEIRO DO MÊS ganhou o botão
  de baixar (seta ⬇ ao lado do título). Gera o relatório A4 com a
  moldura dourada: cartões de entradas/saídas/saldo/lucro, recebido por
  forma (Pix, dinheiro, crédito, débito, outras), comissões estimadas
  da equipe e a lista de saídas do mês com datas. Arquivo
  "financeiro-MMAAAA.pdf". Sem internet, cai para a impressão simples.
- **Financeiro por forma de pagamento (v1.9.8.5)**: o FINANCEIRO DO MÊS
  ganhou o card "RECEBIDO POR FORMA DE PAGAMENTO — MÊS" com PIX,
  DINHEIRO, CARTÃO DE CRÉDITO e CARTÃO DE DÉBITO (e "outras / a
  combinar" quando houver) — a soma bate com as entradas do mês. No
  CAIXA FÍSICO, as VENDAS HOJE também mostram a quebra por forma em
  vez do genérico "todas as formas".
- **Busca de peças na OS, com foto (v1.9.8.3)**: o select antigo das
  PEÇAS USADAS virou campo de pesquisa — digita nome ou código, aparece
  a lista com FOTO, estoque e preço, e tocar na sugestão lança a peça e
  dá baixa no estoque. O CATÁLOGO continua lá para escolher vendo fotos.
- **Foto do produto na lupa do PDV (v1.9.8.3)**: os cards da pesquisa do
  CAIXA agora mostram a foto do produto (quando cadastrada), igual ao
  Estoque.
- Testado: OS real → prefill completo (NEG-2026-001, Apple iPhone 11,
  IMEI, 350,00, 90 dias → 21/02/2027); venda real → prefill (VD-…,
  produto, 45,00 → 22/02/2027); WhatsApp puxado do cadastro (cliente
  "Delio": venda sem telefone → campo preenchido com o tel do cadastro;
  OS com telefone antigo → cadastro atualizado vence); olho centrado a
  0px; QR carregando; selo, backup e PDV intactos.
