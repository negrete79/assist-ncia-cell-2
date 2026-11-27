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

00000000. **ATUALIZAÇÃO v1.9.9.10 — 1 ATIVAÇÃO PARA TODOS OS APARELHOS DA LOJA:**
    Pergunta do lojista: "quando uso o sistema conectado ao outro aparelho,
    tenho de ativar o segundo?" — Antes, sim: a licença era POR APARELHO
    (cada deviceId era uma loja diferente no servidor) e a bancada precisava
    de ativação própria — ou de novo contato com o suporte. AGORA NÃO
    PRECISA MAIS: a licença é da LOJA. Todo aparelho pareado ao backup
    (código + PIN — o QR do modo bancada) usa a MESMA licença do aparelho
    principal.
    - Quem pareou HERDA: trial, licença paga, plano e vencimento — na hora,
      sem digitar chave nem pagar de novo.
    - Chave de ativação ou Pix feitos em QUALQUER aparelho pareado
      creditam a LOJA — ativa/renova todos de uma vez.
    - Aparelho SEM pareamento continua com a licença dele (comportamento de
      sempre, anti-reset por WhatsApp mantido).
    - Backup salvo ANTES desta versão não tem o did do dono embutido: a
      licença compartilhada liga na PRIMEIRA salva depois da atualização
      (o balcão salva sozinho a cada mudança — automático).
    COMO FUNCIONA (sem migration de banco): o did do aparelho DONO do
    backup viaja dentro do próprio backup (config._licDid) e o servidor
    resolve a licença pelo par cod+PIN em lic/sync, lic/pay e ativar-chave.
    SERVIDOR: src/lib/lic.ts (+resolveOwnerByBackup) e as rotas
    src/app/api/lic/sync, lic/pay e lic/ativar-chave.
    SITE: lic-gate.js (manda cod+PIN no sync/Pix/chave + aviso "aparelho
    vinculado à loja" na tela de bloqueio) e app.html (dono embutido no
    backup ao salvar + re-sync da licença na entrada pelo QR).
    TESTADO: servidor REAL (Next+Prisma): bancada pareada herdou a licença
    de 1 ano do dono (shared:true); chave digitada NA bancada creditou a
    loja (+30 dias → 395 restantes); Pix NA bancada com loja licenciada →
    "Licença já ativa"; PIN errado → volta ao estado próprio do aparelho.
    Navegador (2 aparelhos): bancada entrou pelo QR e abriu LICENCIADA sem
    ativar nada — 365 dias herdados, sem bloqueio, OS da loja ao vivo.
0000000. **ATUALIZAÇÃO v1.9.9.9 — RASTREIO DO CLIENTE ATUALIZA COM O MODO BANCADA (correção do bug reportado):**
    O lojista mudou o status na bancada (ORÇAMENTO → EM REPARO) e o link de
    rastreio do CLIENTE continuava mostrando ORÇAMENTO. Causas encontradas:
    (1) Ao ABRIR o app, o aparelho republica TODAS as OSs na nuvem do
    rastreio (ntfy.sh) usando o banco LOCAL — no balcão, que ainda não tinha
    puxado a sincronização, isso publicou o status VELHO (21:17) POR CIMA do
    novo que a bancada tinha publicado (21:15) — e o cliente mostra sempre a
    ÚLTIMA mensagem do canal. (2) Quando o status chega pela sincronização,
    o aparelho que recebeu não republicava o rastreio — o cliente só
    atualizava se o celular da bancada conseguisse publicar direto no ntfy.
    CORREÇÃO (só no APP — o servidor NÃO muda nesta versão):
    - Quem recebe mudança pela sincronização REPUBLICA o rastreio das OSs
      alteradas com o estado NOVO — o balcão, sempre ligado no balcão/bancada,
      vira o publicador confiável: o cliente atualiza mesmo se o celular da
      bancada estiver sem acesso ao ntfy naquele momento.
    - A renovação de abertura agora SÓ roda depois que o aparelho adotou a
      nuvem (syncBootPronto) — nunca mais publica estado velho por cima do
      estado novo.
    TESTADO (2 aparelhos simulados, stub de ntfy): bancada mudou
    ORÇAMENTO → EM REPARO; balcão puxou pela sincronização e republicou o
    rastreio com EM REPARO; NENHUMA publicação com estado velho depois da
    mudança; sem loops (publicações estáveis, trackDirty limpo).
000000. **ATUALIZAÇÃO v1.9.9.8 — MODO BANCADA: balcão ⇄ bancada ao vivo (como WhatsApp Web):**
    o que faltava era usar o sistema em dois lugares ao mesmo tempo. Agora o
    celular/tablet da BANCADA escaneia um QR mostrado no BALCÃO
    (Configurações → MODO BANCADA → CONECTAR APARELHO — MOSTRAR QR) e passa a
    usar o MESMO sistema com os MESMOS dados. Mudou de um lado, o outro vê em
    segundos: status, laudo, serviços, peças, pagamentos, clientes, vendas,
    estoque e FOTOS (fotos tiradas na bancada aparecem no balcão, e vice-versa).
    - Como funciona: usa o MESMO acesso do backup na nuvem (código + PIN).
      Cada alteração sobe pra nuvem sozinha (com fotos) e cada aparelho
      confere a nuvem a cada 4 s e puxa o que mudou — chip ● AO VIVO /
      ● NUVEM OFFLINE no canto superior direito (toque nele pra abrir o modal).
    - Salvou o backup na nuvem uma vez? A sincronização LIGA SOZINHA nesse
      aparelho e o QR já sai pronto.
    - O aparelho da bancada entra pelo link do QR (?b=CÓDIGO:PIN); o código
      some da URL depois de abrir. O QR vale como a SENHA DA LOJA — não
      mostre para clientes nem espalhe foto dele.
    - Proteção anti-apagão: aparelho VAZIO não salva na nuvem por cima do
      backup real sem confirmar (evita zerar tudo por acidente). No aparelho
      vazio o certo é RESTAURAR DA NUVEM (código + PIN) ou escanear o QR do
      outro aparelho.
    - "SINCRONIZAR AGORA" força envio+puxada; "DESCONECTAR ESTE APARELHO"
      desliga a sincronização onde precisar (os dados ficam no aparelho).
    - SERVIDOR (obrigatório pro chip de status e para o sync completo):
      /api/backup ganhou o ato "check" (conferir se mudou, sem baixar nada).
      Arquivo novo na pasta servidor: src/app/api/backup/route.ts —
      substitua/adicione no projeto e REBUILD/REINICIE (mesmo processo da
      cura v1.9.9.5). Com o servidor antigo o modo bancada AINDA funciona
      (o app percebe e passa a conferir pelo tamanho do backup, baixando um
      pouco mais a cada conferência) — mas atualize os dois lados junto.
    - TESTADO de ponta a ponta (2 aparelhos simulados em origens separadas):
      bancada adotou OS+CPF+fotos do QR; mudou status pra PRONTO e registrou
      foto — balcão recebeu ao vivo; mudança na nuvem com o balcão ABERTO
      foi aplicada SEM recarregar (badge ENTREGUE na tela); aparelho vazio
      não sobrescreveu a nuvem. Provas em exemplos-pdf/bancada-*.png.
00000. **ATUALIZAÇÃO v1.9.9.7 — CPF e COR no CERTIFICADO DE GARANTIA:**
    o certificado de garantia (serviço) não mostrava CPF do cliente nem
    cor do aparelho. Agora, ao digitar o nº da OS, o certificado puxa o
    CPF (do cadastro vinculado ou do campo da OS) e a COR e imprime as
    duas caixas novas logo depois de CLIENTE (no PDF, na impressão e no
    envio pelo WhatsApp). Sem OS vinculada, as caixas não aparecem.
    IMPORTANTE — o resumo completo que você mandou foi gerado pelo app
    ANTIGO: a prova é o nome do arquivo ("OS-NEG-2026-001-…pdf"; no app
    novo o resumo baixa como "NEG-2026-001-RESUMO.pdf"). No app v1.9.9.6
    o resumo JÁ traz CPF e COR — testado com OS com cadastro vinculado e
    também sem cadastro (CPF/cor salvos na própria OS). Se ainda sair
    sem, o app.html do site não foi atualizado: suba o arquivo novo e
    force a atualização no celular (Ctrl+F5 no PC / limpar dados do
    navegador ou aguardar o aviso de atualização).
0000. **ATUALIZAÇÃO v1.9.9.6 — cupom e resumo completos (igual ao WhatsApp):**
    - **Cupom PDF**: agora tem a DATA/HORA da venda no cabeçalho (como no
      comprovante do WhatsApp, ex.: "26/11, 14:49"); o nome do item não
      corta mais no meio ("Troca de Tel…" → quebra em 2 linhas e mostra
      tudo); os pagamentos saem como "Pagamento Pix: …" / "Pagamento
      Dinheiro: …"; e a ALTURA DA PÁGINA passou a ser calculada pelo
      conteúdo real — antes a fórmula subestimava ~20mm e o FIM DO CUPOM
      (Pagamento Dinheiro, agradecimento e rodapé) ficava FORA da página,
      invisível no PDF. Tudo agora cabe, testado com Pix 150 + Dinheiro
      100 e item de 31 caracteres.
    - **Resumo completo**: a seção "1. CLIENTE E APARELHO" ganhou o CPF
      do cliente (do cadastro vinculado, como na OS) e a COR do aparelho.
      Em "PAGAMENTOS RECEBIDOS" voltou a sair a FORMA de cada pagamento
      (Pix/Dinheiro — antes aparecia "• — — R$ …" porque o resumo lia o
      campo errado) com a data de cada um.
    - **Nomes dos arquivos desembaralhados**: a OS de 1 página baixava
      como "NEG-2026-001.pdf" e o resumo completo baixava como
      "OS-NEG-2026-001-CLIENTE.pdf" (cruzados). Agora: OS →
      "OS-NEG-2026-001-Nome-Cliente.pdf" e resumo →
      "NEG-2026-001-RESUMO.pdf".
    - **OS de 1 página: NADA mudou no conteúdo** (só o nome do arquivo).
      Exemplos reais gerados no teste estão em download/pdf-corrigidos-exemplo/.
000. **ATUALIZAÇÃO v1.9.9.5 — o selo do vencimento voltou:**
    o cartão do painel mostrava "✓ ATIVO · Chave — 30 dias" com
    "Vencimento: —". Causa real: a loja estava gravada no servidor como
    ativa SEM data (escrita por versão antiga do servidor na ativação
    por chave). Cura em 2 lados:
    - **Servidor**: nova função `storeStateHealed()` — se a loja está
      ativa sem data e não é vitalícia, recupera o vencimento verdadeiro
      pela chave usada (usedAt + dias), grava de volta e devolve o estado
      certo. Arquivos alterados estão em `download/server-v9995/` com o
      LEIA-ME-DEPLOY.txt (precisa substituir + reiniciar o servidor).
    - **App**: enquanto a data não chega, o cartão mostra
      "Vencimento: a confirmar…" — nunca mais "—".
    Testado: loja venenosa no dev → sync devolveu usedAt+30 dias EXATO,
    banco curado; navegador simulando o celular → cartão
    "Vencimento: 23 Dez 2026" e selo "ATIVADO ✅ • até 23/12/2026" na
    primeira recarga, F5 mantém. ✅
00. **ATUALIZAÇÃO v1.9.9.4 — botão LIMPAR HISTÓRICO fora do Painel:**
   o bloco "MANUTENÇÃO" (com o botão vermelho 🧹 LIMPAR HISTÓRICO DE
   VENDAS) estava no MEIO do Painel do Dia, logo depois do gráfico — um
   toque acidental no celular podia apagar o histórico. **Removido do
   Painel** e realocado para o FIM das Configurações, agrupado com a
   "ZONA DE RISCO — ZERAR SISTEMA" (e atrás da senha de administrador,
   que as Configurações já exigem). As 2 confirmações continuam: sem
   confirmar, nada é apagado (testado).
0. **ATUALIZAÇÃO v1.9.9.3 — CPF/cor por lei + ativação com 2 opções:**
   - **Cadastro do cliente**: CPF agora OBRIGATÓRIO (valida dígitos,
     bloqueia CPF duplicado de outro cliente, aplica máscara
     000.000.000-00 ao digitar) + campo ENDEREÇO novo;
   - **CPF da OS vai pro cadastro**: ao salvar uma OS, o cliente é
     criado/atualizado no cadastro COM o CPF (antes ficava só na OS);
   - **Lista de clientes**: mostra o CPF de cada um e a lupa agora
     encontra por CPF (com ou sem pontuação);
   - **OS em PDF com dados completos do cliente**: nome, CPF, WhatsApp,
     ENDEREÇO do cadastro (quando tiver), cor, aparelho, IMEI, peças com
     quantidade e serviços — a caixa de dados cresce sozinha pra caber;
   - **OS**: CPF válido e cor do aparelho já eram obrigatórios — seguem
     obrigatórios (nada mudou aqui, só reforçado no cadastro);
   - **Ativação com 2 opções** (Gerenciar Plano, no botão do painel
     "Ativar / Gerenciar"): botão dourado **ATIVAÇÃO DIRETA (PIX)** e
     **🔑 ATIVAR COM A CHAVE** (o campo de código agora aparece sempre,
     inclusive com o plano já ativo, pra renovar com chave).
1. **Painel profissional**: o cartão agora mostra o nome real do plano —
   "✓ ATIVO · Chave — 30 dias · Vencimento: 26 Dez 2026" (antes dizia só
   "Plano ativo"). Vitalício aparece sem data mesmo.
2. **Selo**: "ATIVADO ✅ • até DD/MM/AAAA" quando tem data; vitalício
   fica sem data.
3. **Limpeza de histórico** (Configurações → fim da página, na área de
   risco, atrás da senha de administrador): botão
   "🧹 LIMPAR HISTÓRICO DE VENDAS" com DUAS confirmações. Apaga só o
   histórico de vendas — não apaga OS, estoque, clientes nem caixa.
   (v1.9.9.4: saiu do Painel do Dia para evitar toque acidental.)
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
- v1.9.9.3: cadastro sem CPF bloqueia; CPF inválido bloqueia; CPF
  duplicado bloqueia ("já está no cadastro de: …"); cliente criado por OS
  ganha o CPF no cadastro; lista mostra CPF e busca por CPF ✓; PDF gerou
  com cadastro + endereço sem erro ✓; Gerenciar mostra ATIVAÇÃO DIRETA
  (PIX) e ATIVAR COM A CHAVE nos modos trial e ativo ✓; F5 ×2 mantém
  "Chave — 60 dias / 25 Jan 2027" ✓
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
