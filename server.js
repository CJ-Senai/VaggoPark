const express = require('express');
const mysql   = require('mysql2');
const cors    = require('cors');

const app = express();
app.use(cors({
  origin: ['http://127.0.0.1:5500', 'http://localhost:5500', 'http://localhost:3000'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());



const db = mysql.createConnection({
  host:     'localhost',
  user:     'root',
  password: 'root',
  database: 'vaggo'
});

db.connect(err => {
  if (err) { console.error('❌ Erro ao conectar no banco:', err.message); process.exit(1); }
  console.log('✅ Banco de dados conectado');
});


// ═══════════════════════════════════════════
//  LOGIN
// ═══════════════════════════════════════════

app.post('/login', (req, res) => {
  const { email, senha } = req.body;

  db.query(
    'SELECT id, nome, admin FROM usuarios WHERE email = ? AND senha = ?',
    [email, senha],
    (err, r) => {
      if (err)       return res.status(500).json({ erro: 'Erro no servidor' });
      if (!r.length) return res.status(401).json({ erro: 'E-mail ou senha inválidos' });
      res.json({ usuario: r[0] });
    }
  );
});


// ═══════════════════════════════════════════
//  REGISTRO
// ═══════════════════════════════════════════

app.post('/registro', (req, res) => {
  const { nome, email, senha } = req.body;

  db.query(
    'SELECT id FROM usuarios WHERE email = ?',
    [email],
    (err, resultado) => {
      if (err)              return res.status(500).json({ erro: 'Erro no servidor' });
      if (resultado.length) return res.status(400).json({ erro: 'E-mail já cadastrado' });

      db.query(
        'INSERT INTO usuarios (nome, email, senha) VALUES (?, ?, ?)',
        [nome, email, senha],
        (err2, result) => {
          if (err2) return res.status(500).json({ erro: 'Erro ao cadastrar' });
          res.status(201).json({ ok: true, id: result.insertId });
        }
      );
    }
  );
});


// ═══════════════════════════════════════════
//  ESTACIONAMENTOS
// ═══════════════════════════════════════════

app.get('/estacionamentos', (req, res) => {
  db.query(`
    SELECT
      e.*,
      (e.vagas_total - COUNT(r.id)) AS vagas_livres,
      ROUND(COALESCE(AVG(av.nota), 0), 1) AS media_avaliacoes,
      COUNT(DISTINCT av.id)               AS total_avaliacoes
    FROM estacionamentos e
    LEFT JOIN reservas r
      ON r.estacionamento_id = e.id AND r.status IN ('ativa', 'em_andamento')
    LEFT JOIN avaliacoes av
      ON av.estacionamento_id = e.id
    GROUP BY e.id
  `, (err, r) => {
    if (err) return res.status(500).json({ erro: 'Erro ao buscar estacionamentos' });
    res.json(r);
  });
});


// ═══════════════════════════════════════════
//  RESERVAS — criar (com agendamento)
// ═══════════════════════════════════════════

app.post('/reservas', (req, res) => {
  const {
    usuario_id,
    estacionamento_id,
    nome_cliente,
    tipo_veiculo,
    placa,
    horas        = 1,
    valor_total  = 0,
    pagamento_id = null,
    // Agendamento: se informado, reserva futura; se não, reserva imediata
    entrada_agendada = null,
    saida_agendada   = null
  } = req.body;

  db.query(`
    INSERT INTO reservas
      (usuario_id, estacionamento_id, nome_cliente, tipo_veiculo,
       placa, horas, valor_total, pagamento_id, data_hora,
       entrada_agendada, saida_agendada, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, 'ativa')
  `,
  [usuario_id, estacionamento_id, nome_cliente, tipo_veiculo,
   placa, horas, valor_total, pagamento_id,
   entrada_agendada || null, saida_agendada || null],
  (err, r) => {
    if (err) return res.status(500).json({ erro: 'Erro ao criar reserva', detalhe: err.message });
    res.json({ ok: true, id: r.insertId });
  });
});


// ═══════════════════════════════════════════
//  RESERVAS — listar
// ═══════════════════════════════════════════

app.get('/reservas', (req, res) => {
  const { usuario_id } = req.query;

  db.query(`
    SELECT r.*, e.nome AS estacionamento_nome
    FROM reservas r
    JOIN estacionamentos e ON e.id = r.estacionamento_id
    WHERE r.usuario_id = ?
      AND (
        r.status IN ('ativa', 'em_andamento')
        OR (r.status = 'concluida' AND r.saida_em >= NOW() - INTERVAL 24 HOUR)
      )
    ORDER BY r.id DESC
  `,
  [usuario_id],
  (err, r) => {
    if (err) return res.status(500).json({ erro: 'Erro ao listar reservas' });
    res.json(r);
  });
});


// ═══════════════════════════════════════════
//  RESERVAS — cancelar
// ═══════════════════════════════════════════

app.delete('/reservas/:id', (req, res) => {
  db.query(
    "UPDATE reservas SET status = 'cancelada' WHERE id = ?",
    [req.params.id],
    err => {
      if (err) return res.status(500).json({ erro: 'Erro ao cancelar reserva' });
      res.json({ ok: true });
    }
  );
});


// ═══════════════════════════════════════════
//  RESERVAS — registrar entrada (check-in)
// ═══════════════════════════════════════════

app.post('/reservas/:id/checkin', (req, res) => {
  const { id } = req.params;

  db.query('SELECT status FROM reservas WHERE id = ?', [id], (err, r) => {
    if (err) {
      console.error('❌ checkin SELECT erro:', err.message);
      return res.status(500).json({ erro: 'Erro no servidor', detalhe: err.message });
    }
    if (!r.length) return res.status(404).json({ erro: 'Reserva não encontrada' });
    if (r[0].status !== 'ativa') {
      return res.status(400).json({ erro: 'Esta reserva não está aguardando entrada.' });
    }

    db.query(
      "UPDATE reservas SET status = 'em_andamento', entrada_em = NOW() WHERE id = ?",
      [id],
      (err2) => {
        if (err2) {
          console.error('❌ checkin UPDATE erro:', err2.message);
          return res.status(500).json({ erro: 'Erro ao registrar entrada', detalhe: err2.message });
        }
        res.json({ ok: true });
      }
    );
  });
});


// ═══════════════════════════════════════════
//  RESERVAS — registrar saída (check-out) + valor final
// ═══════════════════════════════════════════

app.post('/reservas/:id/checkout', (req, res) => {
  const { id } = req.params;

  db.query(`
    SELECT r.entrada_em, e.preco_hora, e.id AS estacionamento_id
    FROM reservas r
    JOIN estacionamentos e ON e.id = r.estacionamento_id
    WHERE r.id = ? AND r.status = 'em_andamento'
  `, [id], (err, r) => {
    if (err)       return res.status(500).json({ erro: 'Erro no servidor' });
    if (!r.length) return res.status(400).json({ erro: 'Esta reserva não está em andamento.' });

    const entrada = new Date(r[0].entrada_em);
    const agora   = new Date();

    const minutosEstacionado = Math.max(1, Math.round((agora - entrada) / 60000));
    const horasCobradas      = Math.ceil(minutosEstacionado / 60);
    const valorFinal         = Number(r[0].preco_hora) * horasCobradas;

    db.query(
      "UPDATE reservas SET status = 'concluida', saida_em = NOW(), valor_final = ? WHERE id = ?",
      [valorFinal, id],
      err2 => {
        if (err2) return res.status(500).json({ erro: 'Erro ao registrar saída' });
        // Retorna estacionamento_id para abrir modal de avaliação no frontend
        res.json({
          ok: true,
          valor_final: valorFinal,
          minutos_estacionado: minutosEstacionado,
          estacionamento_id: r[0].estacionamento_id
        });
      }
    );
  });
});


// ═══════════════════════════════════════════
//  AVALIAÇÕES — criar
// ═══════════════════════════════════════════

app.post('/avaliacoes', (req, res) => {
  const { usuario_id, estacionamento_id, nota, comentario = '' } = req.body;

  if (!nota || nota < 1 || nota > 5) {
    return res.status(400).json({ erro: 'Nota deve ser entre 1 e 5' });
  }

  // Só permite avaliar se o usuário já usou o estacionamento
  db.query(
    `SELECT id FROM reservas
     WHERE usuario_id = ? AND estacionamento_id = ? AND status = 'concluida'
     LIMIT 1`,
    [usuario_id, estacionamento_id],
    (err, r) => {
      if (err)       return res.status(500).json({ erro: 'Erro no servidor' });
      if (!r.length) return res.status(403).json({ erro: 'Você precisa concluir uma reserva para avaliar.' });

      // Upsert — uma avaliação por usuário por estacionamento
      db.query(
        `INSERT INTO avaliacoes (usuario_id, estacionamento_id, nota, comentario, criado_em)
         VALUES (?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE nota = VALUES(nota), comentario = VALUES(comentario), criado_em = NOW()`,
        [usuario_id, estacionamento_id, nota, comentario],
        (err2) => {
          if (err2) return res.status(500).json({ erro: 'Erro ao salvar avaliação', detalhe: err2.message });
          res.json({ ok: true });
        }
      );
    }
  );
});


// ═══════════════════════════════════════════
//  AVALIAÇÕES — listar por estacionamento
// ═══════════════════════════════════════════

app.get('/avaliacoes/:estacionamento_id', (req, res) => {
  db.query(
    `SELECT av.nota, av.comentario, av.criado_em, u.nome AS autor
     FROM avaliacoes av
     JOIN usuarios u ON u.id = av.usuario_id
     WHERE av.estacionamento_id = ?
     ORDER BY av.criado_em DESC
     LIMIT 20`,
    [req.params.estacionamento_id],
    (err, r) => {
      if (err) return res.status(500).json({ erro: 'Erro ao buscar avaliações' });
      res.json(r);
    }
  );
});


// ═══════════════════════════════════════════
//  AVALIAÇÕES — verificar se usuário já avaliou
// ═══════════════════════════════════════════

app.get('/avaliacoes/:estacionamento_id/minha', (req, res) => {
  const { usuario_id } = req.query;
  db.query(
    `SELECT nota, comentario FROM avaliacoes
     WHERE usuario_id = ? AND estacionamento_id = ?`,
    [usuario_id, req.params.estacionamento_id],
    (err, r) => {
      if (err) return res.status(500).json({ erro: 'Erro no servidor' });
      res.json(r[0] || null);
    }
  );
});


// DASHBOARD
app.get('/admin/dashboard', (req, res) => {

  db.query(`
    SELECT
      (SELECT COUNT(*) FROM usuarios) usuarios,
      (SELECT COUNT(*) FROM estacionamentos) estacionamentos,
      (SELECT COUNT(*) FROM reservas) reservas,
      (SELECT COUNT(*) FROM reservas WHERE status='ativa') reservas_ativas,
      (SELECT COUNT(*) FROM avaliacoes) avaliacoes,
      (SELECT COALESCE(SUM(valor_final), 0) FROM reservas WHERE status='concluida') receita_total
  `, (err, r) => {

    if (err)
      return res.status(500).json({ erro: err.message });

    res.json(r[0]);

  });

});


// TODAS AS RESERVAS
app.get('/admin/reservas', (req, res) => {

  db.query(`
    SELECT
      r.*,
      u.nome AS usuario_nome,
      e.nome AS estacionamento_nome
    FROM reservas r
    JOIN usuarios u ON u.id = r.usuario_id
    JOIN estacionamentos e ON e.id = r.estacionamento_id
    ORDER BY r.id DESC
  `, (err, r) => {

    if (err)
      return res.status(500).json({ erro: err.message });

    res.json(r);

  });

});


// TODOS USUÁRIOS
app.get('/admin/usuarios', (req, res) => {

  // Observação: nunca selecionar u.senha aqui — o painel admin não deve
  // expor senhas de usuários, mesmo internamente.
  db.query(`
    SELECT
      u.id,
      u.nome,
      u.email,
      COUNT(r.id) reservas
    FROM usuarios u
    LEFT JOIN reservas r
      ON r.usuario_id = u.id
    GROUP BY u.id, u.nome, u.email
  `, (err, r) => {

    if (err)
      return res.status(500).json({ erro: err.message });

    res.json(r);

  });

});


// TODAS AVALIAÇÕES
app.get('/admin/avaliacoes', (req, res) => {

  db.query(`
    SELECT
      a.*,
      u.nome AS usuario_nome,
      e.nome AS estacionamento_nome
    FROM avaliacoes a
    JOIN usuarios u
      ON u.id = a.usuario_id
    JOIN estacionamentos e
      ON e.id = a.estacionamento_id
    ORDER BY a.criado_em DESC
  `, (err, r) => {

    if (err)
      return res.status(500).json({ erro: err.message });

    res.json(r);

  });

});


// CRIAR ESTACIONAMENTO
app.post('/admin/estacionamentos', (req, res) => {

  const {
    nome,
    endereco,
    latitude,
    longitude,
    vagas_total,
    preco_hora
  } = req.body;

  if (!nome || !endereco || !vagas_total || !preco_hora) {
    return res.status(400).json({ erro: 'Preencha nome, endereço, vagas e preço por hora.' });
  }

  if (Number(vagas_total) <= 0 || Number(preco_hora) <= 0) {
    return res.status(400).json({ erro: 'Vagas e preço por hora devem ser maiores que zero.' });
  }

  db.query(`
    INSERT INTO estacionamentos
    (
      nome,
      endereco,
      latitude,
      longitude,
      vagas_total,
      preco_hora
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `,
  [
    nome,
    endereco,
    latitude || null,
    longitude || null,
    vagas_total,
    preco_hora
  ],
  (err, r) => {

    if (err)
      return res.status(500).json({ erro: err.message });

    res.json({
      ok: true,
      id: r.insertId
    });

  });

});


// EDITAR ESTACIONAMENTO
app.put('/admin/estacionamentos/:id', (req, res) => {

  const { nome, endereco, latitude, longitude, vagas_total, preco_hora } = req.body;

  if (!nome || !endereco || !vagas_total || !preco_hora) {
    return res.status(400).json({ erro: 'Preencha nome, endereço, vagas e preço por hora.' });
  }

  if (Number(vagas_total) <= 0 || Number(preco_hora) <= 0) {
    return res.status(400).json({ erro: 'Vagas e preço por hora devem ser maiores que zero.' });
  }

  db.query(
    `UPDATE estacionamentos
     SET nome = ?, endereco = ?, latitude = ?, longitude = ?, vagas_total = ?, preco_hora = ?
     WHERE id = ?`,
    [nome, endereco, latitude || null, longitude || null, vagas_total, preco_hora, req.params.id],
    (err, r) => {
      if (err) return res.status(500).json({ erro: err.message });
      if (r.affectedRows === 0) return res.status(404).json({ erro: 'Estacionamento não encontrado.' });
      res.json({ ok: true });
    }
  );

});


// EXCLUIR ESTACIONAMENTO
app.delete('/admin/estacionamentos/:id', (req, res) => {

  db.query('DELETE FROM estacionamentos WHERE id = ?', [req.params.id], (err) => {

    if (err) {
      // Provavelmente existem reservas vinculadas a este estacionamento
      return res.status(400).json({ erro: 'Não é possível excluir: existem reservas vinculadas a este estacionamento.' });
    }

    res.json({ ok: true });

  });

});


// EXCLUIR AVALIAÇÃO (moderação)
app.delete('/admin/avaliacoes/:id', (req, res) => {

  db.query('DELETE FROM avaliacoes WHERE id = ?', [req.params.id], (err) => {

    if (err)
      return res.status(500).json({ erro: err.message });

    res.json({ ok: true });

  });

});


// EXCLUIR USUÁRIO
app.delete('/admin/usuarios/:id', (req, res) => {

  const { id } = req.params;

  // Remove avaliações, reservas e depois o usuário
  db.query('DELETE FROM avaliacoes WHERE usuario_id = ?', [id], (err) => {
    if (err) return res.status(500).json({ erro: 'Erro ao remover avaliações do usuário.' });

    db.query('DELETE FROM reservas WHERE usuario_id = ?', [id], (err2) => {
      if (err2) return res.status(500).json({ erro: 'Erro ao remover reservas do usuário.' });

      db.query('DELETE FROM usuarios WHERE id = ?', [id], (err3, r) => {
        if (err3) return res.status(500).json({ erro: err3.message });
        if (r.affectedRows === 0) return res.status(404).json({ erro: 'Usuário não encontrado.' });
        res.json({ ok: true });
      });
    });
  });

});


app.listen(3000, () =>
  console.log('🚀 Vaggo rodando na porta 3000')
);