# NEGRETS — Diagnóstico do deploy (GitHub / Vercel) + Pix dinâmico corrigido

## 1. Diagnóstico: por que não sobe no GitHub?

**O seu HTML NÃO é o problema.** Verifiquei o arquivo que você mandou:

| Verificação | Resultado |
|---|---|
| Sintaxe de todos os 6 blocos de JavaScript | ✅ válida (`node --check`) |
| Codificação UTF-8, sem caracteres quebrados | ✅ |
| Tamanho 216 KB (limite do GitHub: 100 MB) | ✅ muito abaixo |
| Token/segredo exposto no código (o GitHub **bloqueia** o push quando detecta) | ✅ nenhum |

Ou seja: o que está travando é o **processo de envio**, não o código. Como não consigo ver a sua máquina, seguem as 3 causas que respondem por ~95% dos casos. Rode no terminal, dentro da pasta do projeto:

```bash
git push origin main 2>&1 | tail -20   # leia a mensagem real do erro
```

**Causa A — push rejeitado (`rejected` / `fetch first`):** o repositório no GitHub tem commits que você não tem na sua máquina (ex.: algo editado pela Vercel ou pelo site do GitHub). Resolva com:

```bash
git pull --rebase origin main
git push origin main
```

**Causa B — autenticação falhou (`Authentication failed` / 403):** o GitHub **não aceita mais senha**. Precisa de um *Personal Access Token* como senha:

1. Acesse `github.com` → clique na sua foto → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → *Generate new token*;
2. Marque o escopo **`repo`** e gere;
3. Copie o token (começa com `ghp_`) e use ele no lugar da senha quando o git pedir.

**Causa C — envio pelo site do GitHub:** confirme que está no repositório certo (*negrete79* → projeto NEGRET'S), **Add file → Upload files**, arraste o HTML e clique em **Commit changes**. Se aparecer "nothing to commit", é porque o arquivo já estava idêntico — nesse caso o problema é outro (cache do navegador / repo errado).

> Se você usa o VS Code / GitHub Desktop: confira em `git remote -v` se o endereço aponta para o repo certo.

## 2. Diagnóstico: por que não sobe no Vercel?

- **Se a Vercel importa do GitHub** (o mais comum): ela só publica quando o GitHub recebe. Se o push trava, a Vercel fica parada na versão antiga — resolva o GitHub primeiro e ela atualiza sozinha. Se o push funcionou e mesmo assim não publicou, abra a aba **Deployments** na Vercel e veja o erro do build.
- **Se você envia direto na Vercel:** confira se fez deploy do projeto certo e se o HTML está na raiz do repo.

## 3. As 2 falhas reais que encontrei no seu Pix dinâmico (e corrigi)

Seu código está bem escrito e o deploy não travava por isso — mas o **Pix dinâmico nunca funcionaria**, por dois motivos:

1. **A rota `/api/pix` não existia em nenhum lugar.** No Vercel, um site estático não tem backend — o `fetch('/api/pix')` falhava e o sistema voltava silenciosamente pro QR estático (via `openPixStatic`). Corrigido: criei a função serverless **`api/pix.js`** (basta estar na pasta `api/` na raiz do repo que a Vercel detecta sozinha).
2. **O token salvo nas Configurações nunca era enviado ao servidor.** Você salvava em `localStorage.setItem('mp_token_cliente', ...)`, mas o `fetch` do POST e do GET de consulta não levava o token — o backend não teria como criar o Pix. Corrigido: agora o HTML envia o token nas duas chamadas.

Também deixei o fallback intacto: **sem token ou sem backend, o QR estático antigo continua funcionando** como antes.

## 4. Arquivos deste pacote

| Arquivo | O que é |
|---|---|
| `NEGRETS-app-pix-dinamico.html` | Seu sistema com as 2 correções (token enviado ao `/api/pix`). Use este no lugar do seu HTML atual. |
| `api/pix.js` | Função serverless da Vercel que cria o Pix dinâmico e consulta o pagamento no Mercado Pago. |

## 5. Como subir (passo a passo)

### Se o seu projeto na Vercel é o site estático do sistema:

O repositório deve ficar assim na raiz:

```
index.html  (ou o nome do seu HTML)   ← NEGRETS-app-pix-dinamico.html
api/pix.js                             ← a função Pix dinâmica
sw.js (se houver)
```

1. Substitua o HTML pelo corrigido e adicione a pasta `api/`;
2. Suba pro GitHub (seção 1) e a Vercel publica sozinha;
3. Token do Mercado Pago, escolha UMA opção:
   - **Recomendado:** na Vercel → projeto → **Settings → Environment Variables** → adicione `MP_ACCESS_TOKEN` com o valor `APP_USR-...` → **Redeploy**;
   - Ou cole o token dentro do próprio sistema (Mais → Configurações → Pix Automático — fica salvo no navegador que usou).

### Se o seu projeto na Vercel é o sistema de licenciamento (Next.js):

Já deixei tudo pronto nele: `app-source/app-original.html` atualizado com a sua versão corrigida, `public/app.html` regenerado com o gate de licença, e a rota **`src/app/api/pix/route.ts`** criada. Só commit + push.

## 6. Depois do deploy: "ainda aparece a versão antiga!"

O sistema registra um **service worker** (`sw.js`) que guarda a página em cache. Se após publicar o celular continuar mostrando a tela antiga:

- Limpe os dados do site no navegador (Chrome: ⓘ → Configurações do site → Limpar dados), ou
- No `sw.js` do repositório, aumente a versão do cache (ex.: `negrets-v6` → `negrets-v7`) e suba de novo.
