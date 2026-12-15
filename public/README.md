# NEGRET'S SISTEMAS — Assistência Técnica

Sistema completo para assistência técnica de celulares e venda de acessórios. **Arquivo único** (`index.html`), HTML + CSS + JavaScript puro, sem framework e sem build. Dados guardados no aparelho (localStorage `ns_v1`), com exportação/importação de backup.

## Estrutura

```
index.html            Sistema completo: login, Nova OS, Painel, PDV, Clientes, Estoque,
                      Compra de Usado, Orçamentos, Alertas, Garantias, Relatórios,
                      Financeiro (BI), Configurações, PDFs e QR
acompanhamento.html   Página do cliente: status do reparo, aprovação digital do orçamento
                      e Certificado de Garantia
manifest.json         PWA instalável
sw.js                 Service worker (funciona sem internet)
offline.html          Tela quando nada está em cache
icons/                Ícones do aplicativo (azul marinho)
vercel.json           Configuração de deploy na Vercel
```

## 1. Como subir na Vercel

1. Envie **o conteúdo desta pasta** para um repositório GitHub (ou rode `npx vercel` dentro dela).
2. Na importação, o **Framework Preset** deve ficar em **Other** — o `vercel.json` já fixa `"framework": null`. O erro `NEXT_NO_VERSION` aparece quando o preset fica como Next.js.
3. O site é 100% estático: não requer variáveis de ambiente nem banco de dados.

## 2. Perfis de acesso

| Perfil | O que vê |
|---|---|
| **Dono** | Tudo, inclusive Financeiro (BI), Relatórios e Configurações |
| **Balcão / Recepção** | Nova OS, Painel, PDV, Clientes, Estoque, Compra de Usado, Orçamentos, Alertas, Garantias |
| **Técnico de Bancada** | Apenas a própria fila de reparos, diagnóstico e fotos de bancada — **nunca o financeiro** |

- O primeiro acesso cria o **Dono**. Demais membros em *Configurações → Equipe* (usuário, senha em hash SHA-256, cargo).
- 5 senhas erradas bloqueiam o login por 30 segundos.
- **Modo privacidade:** o interruptor "Exibir valores" no topo oculta/mostra todos os valores em um clique (para atender no balcão). Para o técnico ele fica travado em oculto.

## 3. Fluxo principal

1. **Nova OS (registro na entrada):** cliente, WhatsApp, marca/modelo, série/IMEI (validação Luhn), senha/observações, foto pelo balcão — e o **comprovante com QR Code** sai na hora (PDF, etiqueta adesiva e envio por WhatsApp).
2. **Orçamento:** itens com custo e preço; ao enviar, o cliente recebe o link de acompanhamento. O cronômetro de **15 segundos** liga quando uma mensagem do cliente chega: quem responde primeiro fecha o reparo.
3. **Aprovação digital:** o cliente aprova (ou recusa) pela página `acompanhamento.html`; a resposta chega ao sistema pelo ntfy.sh (serviço público, sem servidor próprio).
4. **Bancada:** técnico anexa fotos da placa/microscópio, atualiza o diagnóstico e move o status (bancada → teste → pronta).
5. **Entrega:** registra o recebimento, entrega e emite o **Certificado de Garantia de 90 dias** com QR (PDF).
6. **PDV:** venda por código de barras, desconto, formas de pagamento, baixa de estoque, cupom com Pix e lucro líquido do dia.
7. **Financeiro (BI):** faturamento vs custo real (compras de fornecedor, despesas e peças) = lucro líquido; a receber, a pagar, gráfico de 14 dias e relatório em PDF.

## 4. Configurações

- **Equipe e permissões**, **WhatsApp da loja** (número atual), **Pix** (chave, recebedor, cidade), **Assistente automático** (mensagens de orçamento/status/pronto).
- **Certificado digital A1:** o arquivo `.pfx` é guardado **criptografado com AES-256-GCM** (chave derivada da senha do dono por PBKDF2, 150 mil iterações). A senha nunca é armazenada.
- **Backup:** exportar/importar JSON e zerar o sistema (com confirmação digitada).

## 5. PWA

Instalável em Android (botão **Instalar aplicativo** ou menu do Chrome), iPhone (Compartilhar → Adicionar à Tela de Início) e computador (ícone na barra de endereço). Requer **HTTPS** (na Vercel já é assim). Funciona offline com os dados no aparelho.

## 6. Teste local

```bash
cd negrets-sistemas && python3 -m http.server 8080
# abra http://localhost:8080 (a aprovação digital e os PDFs precisam de internet para os serviços públicos)
```

## 7. Observações

- A transmissão eletrônica de NF-e/NFS-e para a SEFAZ/prefeitura exige integração licenciada; o sistema guarda o certificado A1 criptografado, as séries e o registro de cada nota emitida.
- O atendimento automático 24h usa as mensagens configuradas aqui; a conexão com o número no WhatsApp Business API é feita na implantação.
- A página do cliente e os QRs usam os serviços públicos ntfy.sh e api.qrserver.com (sem custo e sem cadastro).
