# NEGRET'S — Assistência Técnica & Vendas (v6)

Sistema completo para loja de assistência técnica de celulares e venda de acessórios. **Sem framework, sem build do front-end**: `public/app.html` é um único arquivo HTML + CSS + JavaScript puro, pronto para subir na Vercel.

Loja padrão configurada: **DELIO'S ASSISTÊNCIA CELL** (o nome é alterado em *Cadastros → Loja* e aparece em todo o sistema, nos PDFs, nas mensagens e no rastreio).

## 1. Estrutura

```
public/
  app.html          Sistema completo (login, painel, OS, caixa, estoque, clientes, financeiro,
                    notas fiscais, cadastros, agenda, compra de usado, PDV, PDFs, WhatsApp, ntfy)
  track.html        Página pública de rastreio da OS (link enviado ao cliente)
  lic-gate.js       Licença por aparelho (trial 30 dias, sincronização, bloqueio com Pix)
  manifest.json     PWA (instalável)
  sw.js             Service worker (funciona offline)
  offline.html      Tela exibida sem internet
  icons/            icon-192, icon-512, icon-maskable-512, apple-touch-icon, favicon
api/
  lic.js            GET/POST  — registro da licença por DID (aparelho). Mantém o trial no servidor
  pix.js            GET      — cria a cobrança Pix (Mercado Pago) ou retorna o QR
                    POST     — webhook do Mercado Pago: aprova e ativa a licença
  backup.js         GET      — lista os backups da loja (?did=) ou devolve um backup (?did=&id=)
                    POST     — {acao:'salvar'} grava um backup | {acao:'restaurar'} restaura
prisma/
  schema.prisma     Tabelas Licenca (licencas) e BackupLoja (backup_lojas) — o mesmo schema roda em PostgreSQL ou SQLite
scripts/
  vercel-build.sh   Build da Vercel: gera o Prisma Client e cria as tabelas
vercel.json         Build + arquivos estáticos + regras de cache
```

## 2. Como subir na Vercel

1. Crie uma conta gratuita em [vercel.com](https://vercel.com) e um banco Postgres gratuito (Supabase, Neon ou Vercel Postgres). Copie a **connection string** (`DATABASE_URL`).
2. Envie esta pasta para um repositório GitHub (ou use `vercel` CLI: `npx vercel` dentro da pasta).
   > Importe a **pasta do projeto** como raiz (Root Directory = a pasta `negrets`, ou envie o conteúdo dela como raiz do repositório). O `vercel.json` já fixa `"framework": null` — se na tela de importação aparecer Framework Preset, deixe **Other**. Preset Next.js dá o erro `NEXT_NO_VERSION` (este projeto não usa Next.js de propósito).
3. Na Vercel, em **Settings → Environment Variables**, configure:

   | Variável | Obrigatória | Para quê |
   |---|---|---|
   | `DATABASE_URL` | Sim | Tabelas de licenças e backups. Ex.: `postgresql://user:senha@host:5432/db` |
   | `MERCADO_PAGO_ACCESS_TOKEN` | Para Pix real | Token de produção do Mercado Pago. Sem ele o `/api/pix` responde em modo de teste |
   | `MP_WEBHOOK_SECRET` | Recomendada | Assinatura dos webhooks (Mercado Pago → Suas credenciais → Webhooks) |
   | `PUBLIC_URL` | Recomendada | URL pública do site, usada como `notification_url` (ex.: `https://sualoja.vercel.app`) |
   | `PLANOS_JSON` | Opcional | Preços dos planos. Ex.: `{"30":39.9,"60":69.9,"90":99.9,"mensal":34.9,"365":349,"vitalicio":890}` |

4. Clique em **Deploy**. O `scripts/vercel-build.sh` roda `prisma generate` + `prisma db push` e cria as tabelas automaticamente.
5. Abra `https://sua-loja.vercel.app/` — o primeiro acesso cria o usuário **ADMIN** (dono) e inicia o trial de 30 dias.

> Sem `DATABASE_URL`, as páginas funcionam normalmente (os dados ficam no aparelho), mas `/api/lic` e `/api/backup` respondem "indisponível" e a licença não pode ser validada no servidor.

## 3. Primeiro acesso, login e perfis

- **Primeiro acesso:** a tela de login pede o nome do dono e uma senha. Esse usuário é o **ADMIN** (perfil dono, sem restrições). A senha é guardada com **SHA-256** (nunca em texto puro).
- **Usuários da equipe:** em *Cadastros → Equipe*, cada pessoa recebe **cargo** (TÉCNICO ou VENDEDOR), **usuário** (único), **senha** (mínimo 4 dígitos) e **comissão** (%). Senhas também em SHA-256.
- **Perfis e áreas:**

  | Área | ADMIN | TÉCNICO | VENDEDOR |
  |---|---|---|---|
  | Painel, Estoque, Clientes | ✔ | ✔ | ✔ |
  | OS (lista/detalhe), Nova OS, Agenda, Compra de Usado | ✔ | ✔ | — |
  | Caixa, PDV | ✔ | — | ✔ |
  | Financeiro, Notas Fiscais, Cadastros | ✔ | — | — |

- **Trava:** 5 senhas erradas seguidas bloqueiam o login por **30 segundos**.
- **Sair:** menu lateral (☰) → toque no operador → **SAIR**.
- **Senha mestra:** a senha administrativa da loja (Cadastros → Senha administrativa, padrão `1234`) libera ações restritas, como excluir uma OS.

## 4. Dados, backup e offline

- **Fonte principal:** `localStorage` do navegador (chave `negrets_v6`). Ao abrir, o sistema migra automaticamente os dados da versão anterior (`negrets_v5`), sem perder nada.
- **Backup em arquivo:** *Cadastros → Backup → Exportar* gera um `.json`; *Importar* restaura (com confirmação).
- **Backup na nuvem:** *Cadastros → Backup → Salvar na nuvem* usa `/api/backup` (Vercel + banco). A restauração grava antes o estado atual como **"ESTORNO"**, permitindo voltar. Mantém os últimos 50 backups por loja.
- **Supabase (opcional):** em *Cadastros → Supabase* informe URL e chave. Crie a tabela no SQL Editor do Supabase:

  ```sql
  create table if not exists negrets_dados (
    did text primary key,
    dados jsonb not null,
    atualizado timestamptz default now()
  );
  alter table negrets_dados enable row level security;
  create policy "leitura publica" on negrets_dados for select using (true);
  create policy "escrita publica" on negrets_dados for insert with check (true);
  create policy "atualiza publica" on negrets_dados for update using (true);
  ```

  (A chave informada no cadastro é a chave `anon` do projeto. Para uso em produção, troque as políticas acima por autenticação própria.)
- **Offline:** o service worker guarda o app e as bibliotecas. Sem internet, tudo continua funcionando; o rastreio do cliente usa o último estado salvo.

## 5. Licença

- Trial de **30 dias por aparelho** (identificado pelo DID — um hash das características do dispositivo). Apagar o navegador **não** renova o trial, porque o DID fica registrado no servidor.
- Sincronização a cada **5 minutos**; se ficar offline por mais de **72 horas**, o sistema bloqueia com **"ACESSO SUSPENSO"** e mostra o QR Pix do Mercado Pago para renovação.
- Planos padrão: 30 dias R$ 39,90 · 60 dias R$ 69,90 · 90 dias R$ 99,90 · mensal R$ 34,90 · anual R$ 349 · vitalício R$ 890 (altere em `PLANOS_JSON`).
- O WhatsApp de suporte mostrado na tela de bloqueio é configurado em *Cadastros → Licença* (número de WhatsApp do suporte).

## 6. Integrações

| Recurso | Configuração |
|---|---|
| Consulta de IMEI (Anatel) | Cadastros → Consulta de IMEI: informe a URL da sua API no formato `https://…/consulta?imei={imei}` |
| Rastreio e avisos em tempo real | [ntfy.sh](https://ntfy.sh) — público e gratuito, sem cadastro |
| PDFs (OS, orçamento, garantia, termo, cupom, nota, recibo, financeiro) | jsPDF, carregado sob demanda; cabeçalho compacto com o nome da loja ajustado automaticamente |
| QR de Pix (BR Code) | gerado no próprio app; na tela de licença usa a cobrança do Mercado Pago |
| WhatsApp | mensagens prontas com o link de rastreio; um validador central impede links duplicados |

## 7. PWA instalável (celular, tablet e computador)

O sistema é um PWA: abre pelo navegador e pode ser **instalado como aplicativo** (ícone próprio, tela cheia, funciona offline).

- **Android (Chrome):** abra o site, use o botão **INSTALAR** no cabeçalho (ou ⋮ → *Instalar app*). O ícone fica na tela inicial e abre em tela cheia.
- **iPhone/iPad (Safari):** botão *Compartilhar* → *Adicionar à Tela de Início*.
- **Computador (Chrome/Edge):** ícone de instalação na barra de endereço (ou ⋮ → *Instalar NEGRET'S...*).
- **Requisitos:** servir por **HTTPS** (na Vercel já é assim). Abrindo por `http://` fora do `localhost`, o navegador bloqueia a instalação e o service worker — teste local pelo Chrome do computador em `http://localhost:8080` funciona.
- O app é responsivo (celular, tablet e computador) e continua funcionando **sem internet**, com os dados no aparelho.

## 8. Teste local

```bash
cd public && python3 -m http.server 8080
# abra http://localhost:8080/app.html
```

As funções `/api/*` só existem na Vercel (ou com `npx vercel dev`).

Para exercitar as funções localmente com banco em arquivo (SQLite), a partir desta pasta:

```bash
npm install
DATABASE_URL=file:./dev.db bash scripts/vercel-build.sh   # troca o provider para sqlite e cria as tabelas
DATABASE_URL=file:./dev.db npx vercel dev
```

Sem `MERCADO_PAGO_ACCESS_TOKEN`, o `/api/pix` responde em modo de teste e a aprovação pode ser simulada com
`POST /api/pix?mock=1&did=<DID>&plano=30&id=<qualquer número>`. No banco em arquivo, o arquivo `dev.db` fica em `prisma/` e é
apagado a cada novo deploy — use esse modo só para testes e mantenha o Postgres em produção.
