-- ============================================================================
-- NEGRET'S ASSISTÊNCIA CELL — TABELA notas_fiscais
-- Emissão de nota fiscal 100% MANUAL.
-- NÃO há integração com API, Focus NFe, NFe.io, SEFAZ ou certificado digital.
-- O usuário emite a nota no site da prefeitura, por fora; o sistema só
-- organiza os dados e guarda o número, vinculado à OS e ao cliente.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- VARIANTE 1 — SQLite (app Android / armazenamento local do celular)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notas_fiscais (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  os_id             TEXT    NULL,                 -- OS vinculada; NULL = nota manual sem OS
  cliente_id        INTEGER NOT NULL,             -- cliente do cadastro (tabela clientes)
  numero_nota       TEXT    NOT NULL,             -- número gerado pela prefeitura (digitado pelo usuário)
  tipo              TEXT    NOT NULL CHECK (tipo IN ('servico','produto')),  -- NFS-e / NF-e
  descricao         TEXT    NOT NULL,             -- descrição que foi na nota
  valor             REAL    NOT NULL CHECK (valor > 0),                      -- valor total (decimal)
  cpf_cnpj_cliente  TEXT    NULL,                 -- opcional
  data_emissao      TEXT    NOT NULL,             -- data da emissão (AAAA-MM-DD)
  link              TEXT    NULL,                 -- v1.9.9.13: link do PDF/documento da nota (opcional)
  criado_em         TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

-- v1.9.9.13 — se a tabela já existia, adicione só a coluna nova:
-- ALTER TABLE notas_fiscais ADD COLUMN link TEXT;

CREATE INDEX IF NOT EXISTS idx_nf_cliente ON notas_fiscais (cliente_id);
CREATE INDEX IF NOT EXISTS idx_nf_numero  ON notas_fiscais (numero_nota);
CREATE INDEX IF NOT EXISTS idx_nf_data    ON notas_fiscais (data_emissao);
CREATE INDEX IF NOT EXISTS idx_nf_os      ON notas_fiscais (os_id);

-- ----------------------------------------------------------------------------
-- VARIANTE 2 — PostgreSQL / MySQL (backend na nuvem, se houver)
-- Descomente o bloco abaixo e comente o de cima ao usar banco de servidor.
-- ----------------------------------------------------------------------------
-- CREATE TABLE IF NOT EXISTS notas_fiscais (
--   id                SERIAL PRIMARY KEY,          -- MySQL: INT AUTO_INCREMENT PRIMARY KEY
--   os_id             VARCHAR(30)  NULL,
--   cliente_id        INTEGER      NOT NULL,
--   numero_nota       VARCHAR(60)  NOT NULL,
--   tipo              VARCHAR(10)  NOT NULL,        -- 'servico' | 'produto'
--   descricao         TEXT         NOT NULL,
--   valor             DECIMAL(10,2) NOT NULL CHECK (valor > 0),
--   cpf_cnpj_cliente  VARCHAR(20)  NULL,
--   data_emissao      DATE         NOT NULL,
--   link              TEXT         NULL,            -- v1.9.9.13: link do PDF/documento da nota (opcional)
--   criado_em         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
-- );
-- CREATE INDEX idx_nf_cliente ON notas_fiscais (cliente_id);
-- CREATE INDEX idx_nf_numero  ON notas_fiscais (numero_nota);
-- CREATE INDEX idx_nf_data    ON notas_fiscais (data_emissao);
-- CREATE INDEX idx_nf_os      ON notas_fiscais (os_id);

-- ----------------------------------------------------------------------------
-- DADOS DE EXEMPLO (ajuste os cliente_id para os IDs reais do seu cadastro)
-- ----------------------------------------------------------------------------
-- INSERT INTO notas_fiscais
--   (os_id, cliente_id, numero_nota, tipo, descricao, valor, cpf_cnpj_cliente, data_emissao)
-- VALUES
--   ('NEG-2026-012', 42, '00008765', 'produto', 'Venda de acessório — carregador turbo 30W', 89.90, NULL,      '2026-11-25'),
--   (NULL,           57, '00008740', 'servico', 'Serviço de instalação de rastreador veicular', 150.00, '12.345.678/0001-90', '2026-11-24');

-- ----------------------------------------------------------------------------
-- CONSULTAS ÚTEIS
-- ----------------------------------------------------------------------------
-- Todas as notas de uma OS:          SELECT * FROM notas_fiscais WHERE os_id = 'NEG-2026-012';
-- Total notado no mês:               SELECT SUM(valor) FROM notas_fiscais WHERE data_emissao LIKE '2026-11%';
-- Busca por cliente ou nº da nota:   SELECT * FROM notas_fiscais
--                                      WHERE cliente_id = ? OR numero_nota LIKE '%' || ? || '%';
-- OSs PRONTO/ENTREGUE sem nota:      SELECT o.* FROM os o
--                                      WHERE o.status IN ('pronto','entregue')
--                                        AND NOT EXISTS (SELECT 1 FROM notas_fiscais n WHERE n.os_id = o.id);
--
-- REGRA DE NEGÓCIO (importante):
--   • Nada aqui emite nota. O botão "Gerar Nota Fiscal" só abre um formulário
--     pré-preenchido com os dados da OS; o usuário copia, emite manualmente no
--     site da prefeitura e volta para digitar o numero_nota.
--   • Ao salvar, grava-se a nota vinculada à OS (os_id) e ao cliente (cliente_id).
--   • O fluxo da OS não muda: salvar nota NÃO altera status da OS.
