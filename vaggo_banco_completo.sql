-- ═══════════════════════════════════════════
--  VAGGO — Criação completa do banco de dados
--  Execute no MySQL Workbench ou terminal mysql
-- ═══════════════════════════════════════════

DROP DATABASE IF EXISTS vaggo;
CREATE DATABASE vaggo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE vaggo;


-- ═══════════════════════════════════════════
--  TABELAS
-- ═══════════════════════════════════════════

CREATE TABLE usuarios (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  nome     VARCHAR(100) NOT NULL,
  email    VARCHAR(100) NOT NULL UNIQUE,
  senha    VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE estacionamentos (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  nome         VARCHAR(100) NOT NULL,
  endereco     VARCHAR(200),
  latitude     DECIMAL(10,7),
  longitude    DECIMAL(10,7),
  vagas_total  INT NOT NULL DEFAULT 10,
  preco_hora   DECIMAL(8,2) NOT NULL DEFAULT 5.00
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE reservas (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id        INT NOT NULL,
  estacionamento_id INT NOT NULL,
  nome_cliente      VARCHAR(100) NOT NULL,
  tipo_veiculo      ENUM('Carro','Moto','SUV','Van') NOT NULL DEFAULT 'Carro',
  placa             VARCHAR(7) NOT NULL,
  horas             INT NOT NULL DEFAULT 1,
  entrada_agendada  DATETIME NULL DEFAULT NULL,
  saida_agendada    DATETIME NULL DEFAULT NULL,
  valor_total       DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  valor_final       DECIMAL(10,2) NULL,
  pagamento_id      VARCHAR(100) NULL,
  data_hora         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  entrada_em        DATETIME NULL,
  saida_em          DATETIME NULL,
  status            ENUM('ativa','cancelada','concluida','expirada','em_andamento') NOT NULL DEFAULT 'ativa',

  FOREIGN KEY (usuario_id)        REFERENCES usuarios(id)        ON DELETE CASCADE,
  FOREIGN KEY (estacionamento_id) REFERENCES estacionamentos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE avaliacoes (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id        INT NOT NULL,
  estacionamento_id INT NOT NULL,
  nota              TINYINT NOT NULL CHECK (nota BETWEEN 1 AND 5),
  comentario        TEXT NULL,
  criado_em         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_usuario_estac (usuario_id, estacionamento_id),
  FOREIGN KEY (usuario_id)        REFERENCES usuarios(id)        ON DELETE CASCADE,
  FOREIGN KEY (estacionamento_id) REFERENCES estacionamentos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_aval_estac ON avaliacoes (estacionamento_id);


-- ═══════════════════════════════════════════
--  DADOS DE TESTE
--  Cidade usada como referência: Muriaé - MG
-- ═══════════════════════════════════════════

-- Usuários (senha = "123456" em texto plano — troque por hash em produção)
INSERT INTO usuarios (nome, email, senha) VALUES
  ('Admin Vaggo',    'admin@vaggo.com',   '123456'),
  ('João Silva',     'joao@email.com',    '123456'),
  ('Maria Oliveira', 'maria@email.com',   '123456'),
  ('Carlos Souza',   'carlos@email.com',  '123456');


-- Estacionamentos (coordenadas reais de Muriaé - MG)
INSERT INTO estacionamentos (nome, endereco, latitude, longitude, vagas_total, preco_hora) VALUES
  ('Estacionamento Central',    'Praça Silviano Brandão, 100 - Centro, Muriaé',         -21.1301484, -42.3661728, 30, 6.00),
  ('Park Fórum',                'Av. Maestro Albino, 210 - Centro, Muriaé',              -21.1312000, -42.3680000, 20, 5.00),
  ('Estac. Shopping Muriaé',    'Av. Ver. Moacir José, 800 - Aeroporto, Muriaé',         -21.1198000, -42.3590000, 50, 8.00),
  ('Garagem São Lucas',         'Rua Bias Fortes, 340 - Centro, Muriaé',                 -21.1289000, -42.3671000, 15, 4.00),
  ('Parking Express',           'Rua Cel. Pacheco de Medeiros, 55 - Centro, Muriaé',     -21.1325000, -42.3648000, 25, 7.00),
  ('Estacionamento da Câmara',  'Av. Pres. Itamar Franco, 500 - Centro, Muriaé',         -21.1280000, -42.3700000, 12, 3.50);


-- Reservas de teste (variadas para mostrar todos os status na tela)
INSERT INTO reservas
  (usuario_id, estacionamento_id, nome_cliente, tipo_veiculo, placa, horas, valor_total, data_hora, status)
VALUES
  -- Ativa (aparece na sidebar, pode confirmar entrada)
  (2, 1, 'João Silva',     'Carro', 'ABC1D23', 2, 12.00, NOW(), 'ativa'),
  -- Em andamento (entrada já confirmada)
  (3, 2, 'Maria Oliveira', 'Moto',  'XYZ2E34', 1,  5.00, NOW() - INTERVAL 1 HOUR, 'em_andamento'),
  -- Concluída nas últimas 24h (aparece na sidebar)
  (4, 3, 'Carlos Souza',   'Carro', 'DEF3F45', 3, 24.00, NOW() - INTERVAL 5 HOUR, 'concluida'),
  -- Agendada para amanhã
  (2, 4, 'João Silva',     'Carro', 'ABC1D23', 2,  8.00, NOW(), 'ativa');

-- Ajusta entrada_em da reserva em andamento
UPDATE reservas SET entrada_em = NOW() - INTERVAL 45 MINUTE WHERE status = 'em_andamento';
-- Ajusta entrada/saída da reserva concluída e valor final
UPDATE reservas SET entrada_em = NOW() - INTERVAL 5 HOUR, saida_em = NOW() - INTERVAL 2 HOUR, valor_final = 24.00 WHERE status = 'concluida';
-- Agendamento da última reserva
UPDATE reservas SET
  entrada_agendada = NOW() + INTERVAL 1 DAY,
  saida_agendada   = NOW() + INTERVAL 1 DAY + INTERVAL 2 HOUR
WHERE id = 4;


-- Avaliações de teste
INSERT INTO avaliacoes (usuario_id, estacionamento_id, nota, comentario) VALUES
  (2, 1, 5, 'Ótimo estacionamento, muito bem localizado!'),
  (3, 1, 4, 'Bom atendimento, mas poderia ter mais vagas.'),
  (4, 2, 3, 'Regular, a iluminação à noite deixa a desejar.'),
  (2, 3, 5, 'Espaço amplo e seguro, recomendo!'),
  (3, 4, 2, 'Preço bom mas o local é um pouco apertado.'),
  (4, 5, 4, 'Bem organizado e com fácil acesso.');


-- ═══════════════════════════════════════════
--  CONFERÊNCIA RÁPIDA
-- ═══════════════════════════════════════════

SELECT 'usuarios'       AS tabela, COUNT(*) AS registros FROM usuarios
UNION ALL
SELECT 'estacionamentos',           COUNT(*)              FROM estacionamentos
UNION ALL
SELECT 'reservas',                  COUNT(*)              FROM reservas
UNION ALL
SELECT 'avaliacoes',                COUNT(*)              FROM avaliacoes;
