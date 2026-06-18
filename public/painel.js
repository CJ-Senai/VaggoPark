const API = 'http://localhost:3000';
const $ = id => document.getElementById(id);

const usuario = JSON.parse(localStorage.getItem('usuario'));
if (!usuario) location.href = 'login.html';
$('nomeUsuario').textContent = usuario.nome;


// ═══════════════════════════════════════════
//  FAVORITOS (localStorage)
// ═══════════════════════════════════════════

const FAVORITOS_KEY = `vaggo_favoritos_${usuario.id}`;

function getFavoritos() {
  try { return JSON.parse(localStorage.getItem(FAVORITOS_KEY)) || []; }
  catch { return []; }
}

function isFavorito(id) {
  return getFavoritos().includes(Number(id));
}

function toggleFavorito(id) {
  id = Number(id);
  let favs = getFavoritos();
  if (favs.includes(id)) {
    favs = favs.filter(f => f !== id);
  } else {
    favs.push(id);
  }
  localStorage.setItem(FAVORITOS_KEY, JSON.stringify(favs));
  return favs.includes(id);
}


// ───────── ABAS ─────────

document.querySelectorAll('.aba').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.aba').forEach(b => b.classList.remove('ativa'));
    btn.classList.add('ativa');
    const alvo = btn.dataset.aba;
    $('abaEstacionamentos').hidden = alvo !== 'estacionamentos';
    $('abaFavoritos').hidden       = alvo !== 'favoritos';
    if (alvo === 'favoritos') renderizarFavoritos();
  };
});

// Guarda todos os dados carregados para uso nos favoritos e avaliações
let todosEstacionamentos = [];

function renderizarFavoritos() {
  const favIds = getFavoritos();
  const lista  = $('listaFavoritos');
  lista.innerHTML = '';

  const favs = todosEstacionamentos.filter(p => favIds.includes(Number(p.id)));

  if (!favs.length) {
    lista.innerHTML = `
      <div class="empty">
        <div class="empty-icon">
          <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
          </svg>
        </div>
        <p>Sem favoritos</p>
        <span>Clique no ♡ de um estacionamento para favoritar.</span>
      </div>`;
    return;
  }

  favs.forEach(p => lista.appendChild(criarCardEstacionamento(p)));
}


// ───────── PLACA ─────────

function formatarPlaca(v) {
  return v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
}

function validarPlaca(v) {
  return /^[A-Z]{3}\d[A-Z]\d{2}$/.test(v);
}

$('inputPlaca').addEventListener('input', e => {
  e.target.value = formatarPlaca(e.target.value);
});


// ───────── MAPA ─────────

const map = L.map('map', { zoomControl: true }).setView([-21.1301, -42.3662], 14);

L.tileLayer(
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  { attribution: '&copy; OpenStreetMap', maxZoom: 19 }
).addTo(map);

let markers = [];

function makePinSvg(id, available) {
  const cor  = available ? '#7c3aed' : '#6b7280';
  const glow = available ? 'rgba(124,58,237,0.55)' : 'rgba(107,114,128,0.3)';
  return `
    <div class="pin-wrapper">
      <svg xmlns="http://www.w3.org/2000/svg" width="38" height="50" viewBox="0 0 38 50" style="overflow:visible;display:block">
        <defs>
          <filter id="glow_${id}" x="-60%" y="-40%" width="220%" height="200%">
            <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="${glow}" flood-opacity="1"/>
          </filter>
        </defs>
        <path d="M19 2 C9 2 2 9.5 2 18.5 C2 30 19 48 19 48 C19 48 36 30 36 18.5 C36 9.5 29 2 19 2Z"
              fill="${cor}" filter="url(#glow_${id})"/>
        <circle cx="19" cy="18" r="9" fill="rgba(255,255,255,0.18)"/>
        <text x="19" y="23" text-anchor="middle"
              font-family="Inter,sans-serif" font-size="11" font-weight="700" fill="#ffffff">P</text>
      </svg>
    </div>`;
}

function addMarker(p) {
  const lat = Number(p.latitude);
  const lng = Number(p.longitude);
  if (!lat || !lng) return;

  const available = p.vagas_livres > 0;
  const icon = L.divIcon({
    className: '',
    html: makePinSvg(p.id, available),
    iconSize: [38, 50],
    iconAnchor: [19, 48],
    popupAnchor: [0, -50]
  });

  const m = L.marker([lat, lng], { icon }).addTo(map);
  m.bindPopup(`<b>${p.nome}</b><br>${p.vagas_livres} vagas`);
  m.on('click', () => abrirModal(p));

  const el = m.getElement();
  if (el) {
    const wrapper = el.querySelector('.pin-wrapper');
    if (wrapper) {
      wrapper.addEventListener('mouseenter', () => wrapper.style.transform = 'scale(1.25)');
      wrapper.addEventListener('mouseleave', () => wrapper.style.transform = 'scale(1)');
    }
  }
  markers.push(m);
}


// ═══════════════════════════════════════════
//  MODAL — estado global
// ═══════════════════════════════════════════

const modal = $('modal');
let selecionado = null;
let horas       = 1;
let agendando   = false;


// ───────── Abrir / Fechar ─────────

function abrirModal(p) {
  selecionado = p;

  $('inputNome').value  = usuario.nome || '';
  $('inputPlaca').value = '';
  $('modalErro').hidden = true;
  horas = 1;
  $('horasValor').textContent = '1';

  $('modalNome').textContent = p.nome;
  const preco = Number(p.preco_hora) || 0;
  $('modalPrecoLabel').textContent = `R$ ${fmt(preco)} / hora`;

  // Avaliação no topo do modal
  const media  = Number(p.media_avaliacoes) || 0;
  const total  = Number(p.total_avaliacoes) || 0;
  const topDiv = $('modalAvaliacaoTopo');
  if (media > 0) {
    topDiv.innerHTML = `
      <span class="estrelas-mini">${renderEstrelas(media)}</span>
      <span class="media-num">${media.toFixed(1)}</span>
      <span class="media-count">(${total} avaliação${total !== 1 ? 'ões' : ''})</span>
      <button class="btn-ver-avaliacoes" onclick="abrirModalAvaliacao(selecionado)">Ver avaliações</button>`;
  } else {
    topDiv.innerHTML = `<span class="media-count">Sem avaliações ainda.
      <button class="btn-ver-avaliacoes" onclick="abrirModalAvaliacao(selecionado)">Avaliar</button></span>`;
  }

  // Reset agendamento
  agendando = false;
  $('btnAgendamentoNao').classList.add('ag-btn-ativo');
  $('btnAgendamentoSim').classList.remove('ag-btn-ativo');
  mostrarAgendamento(false);
  $('inputEntradaAgendada').value = '';
  $('inputSaidaAgendada').value   = '';

  atualizarResumo();
  irParaEtapa(1);
  modal.classList.add('visivel');
  atualizarBtnRota();
}

function fecharModal() {
  modal.classList.remove('visivel');
  selecionado = null;
  atualizarBtnRota();
}

$('modalFechar').onclick = fecharModal;
modal.querySelector('.modal-overlay').onclick = fecharModal;


// ───────── Agendamento toggle ─────────

// Usa display inline (além do atributo hidden) para garantir que o
// campo realmente desapareça, mesmo que algum estilo do CSS force
// "display" na classe e sobrescreva o [hidden] padrão do navegador.
function mostrarAgendamento(ativo) {
  const campos  = $('camposAgendamento');
  const horasEl = $('campoHoras');

  campos.hidden = !ativo;
  campos.style.display = ativo ? '' : 'none';

  horasEl.hidden = ativo;
  horasEl.style.display = ativo ? 'none' : '';
}

$('btnAgendamentoSim').onclick = () => {
  agendando = true;
  $('btnAgendamentoSim').classList.add('ag-btn-ativo');
  $('btnAgendamentoNao').classList.remove('ag-btn-ativo');
  mostrarAgendamento(true);

  // Preenche sugestão de entrada (+1h a partir de agora)
  const agora   = new Date();
  const entrada = new Date(agora.getTime() + 60 * 60 * 1000);
  const saida   = new Date(agora.getTime() + 2  * 60 * 60 * 1000);
  $('inputEntradaAgendada').value = toLocalDatetimeInput(entrada);
  $('inputSaidaAgendada').value   = toLocalDatetimeInput(saida);
  sincronizarHorasAgendamento();
};

$('btnAgendamentoNao').onclick = () => {
  agendando = false;
  $('btnAgendamentoNao').classList.add('ag-btn-ativo');
  $('btnAgendamentoSim').classList.remove('ag-btn-ativo');
  mostrarAgendamento(false);
  horas = 1;
  $('horasValor').textContent = '1';
  atualizarResumo();
};

function toLocalDatetimeInput(d) {
  // Retorna "YYYY-MM-DDTHH:MM" no fuso local para uso no <input datetime-local>
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sincronizarHorasAgendamento() {
  const e = $('inputEntradaAgendada').value;
  const s = $('inputSaidaAgendada').value;
  if (!e || !s) return;
  const diff = (new Date(s) - new Date(e)) / (1000 * 60 * 60);
  if (diff > 0) {
    horas = Math.ceil(diff);
    atualizarResumo();
  }
}

$('inputEntradaAgendada').addEventListener('change', sincronizarHorasAgendamento);
$('inputSaidaAgendada').addEventListener('change',   sincronizarHorasAgendamento);


// ───────── Navegação entre etapas ─────────

function irParaEtapa(n) {
  ['etapa1', 'etapa2'].forEach((id, i) => {
    $(id).hidden = (i + 1) !== n;
  });
  ['step1dot', 'step2dot'].forEach((id, i) => {
    const el = $(id);
    el.classList.remove('active', 'concluido');
    if (i + 1 < n)       el.classList.add('concluido');
    else if (i + 1 === n) el.classList.add('active');
  });
}


// ───────── Resumo de valor ─────────

function fmt(v) {
  return Number(v).toFixed(2).replace('.', ',');
}

function atualizarResumo() {
  if (!selecionado) return;
  const preco = Number(selecionado.preco_hora) || 0;
  const total = preco * horas;
  $('resumoPrecoHora').textContent = `R$ ${fmt(preco)}`;
  $('resumoHoras').textContent     = `${horas}h`;
  $('resumoTotal').textContent     = `R$ ${fmt(total)}`;
}

$('btnHorasMenos').onclick = () => {
  if (horas > 1)  { horas--; $('horasValor').textContent = horas; atualizarResumo(); }
};
$('btnHorasMais').onclick = () => {
  if (horas < 24) { horas++; $('horasValor').textContent = horas; atualizarResumo(); }
};


// ───────── Etapa 1 → 2: Confirmar reserva ─────────

$('btnIrPagamento').onclick = async () => {
  if (!selecionado) return;

  const nome  = $('inputNome').value.trim();
  const tipo  = $('inputTipo').value;
  const placa = $('inputPlaca').value.toUpperCase();

  if (!nome)                return mostrarErroModal('Digite seu nome.');
  if (!validarPlaca(placa)) return mostrarErroModal('Placa inválida — formato esperado: ABC1D23');
  if (selecionado.vagas_livres <= 0) return mostrarErroModal('Sem vagas disponíveis no momento.');

  // Validação de agendamento
  let entradaAgendada = null;
  let saidaAgendada   = null;
  if (agendando) {
    entradaAgendada = $('inputEntradaAgendada').value;
    saidaAgendada   = $('inputSaidaAgendada').value;
    if (!entradaAgendada || !saidaAgendada) return mostrarErroModal('Preencha os horários de entrada e saída.');
    if (new Date(saidaAgendada) <= new Date(entradaAgendada)) return mostrarErroModal('A saída deve ser após a entrada.');
    if (new Date(entradaAgendada) <= new Date()) return mostrarErroModal('O horário de entrada deve ser no futuro.');
  }

  const btn = $('btnIrPagamento');
  btn.disabled    = true;
  btn.textContent = 'Verificando...';

  try {
    const resReservas = await fetch(`${API}/reservas?usuario_id=${usuario.id}`);
    const reservasAtivas = await resReservas.json();
    const jaReservado = reservasAtivas.some(r => r.estacionamento_id === selecionado.id);
    if (jaReservado) {
      mostrarErroModal('Você já possui uma reserva ativa neste estacionamento.');
      btn.disabled = false;
      btn.innerHTML = `Confirmar Reserva
        <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M5 12h14M12 5l7 7-7 7"/>
        </svg>`;
      return;
    }
  } catch {
    // Se não conseguir verificar, deixa prosseguir — o backend rejeita se necessário
  }

  btn.textContent = 'Reservando...';

  try {
    await criarReserva(nome, tipo, placa, entradaAgendada, saidaAgendada);
  } catch {
    mostrarErroModal('Erro ao realizar reserva. Verifique sua conexão e tente novamente.');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `Confirmar Reserva
      <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M5 12h14M12 5l7 7-7 7"/>
      </svg>`;
  }
};


// ───────── Criar reserva ─────────

async function criarReserva(nome, tipo, placa, entradaAgendada, saidaAgendada) {
  const preco = Number(selecionado.preco_hora) || 0;
  const total = preco * horas;

  const res = await fetch(`${API}/reservas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      usuario_id:        usuario.id,
      estacionamento_id: selecionado.id,
      nome_cliente:      nome,
      tipo_veiculo:      tipo,
      placa,
      horas,
      valor_total:       total,
      entrada_agendada:  entradaAgendada || null,
      saida_agendada:    saidaAgendada   || null
    })
  });

  if (!res.ok) throw new Error('Falha ao criar reserva');

  // Etapa 2 — Sucesso
  irParaEtapa(2);
  $('sucessoTexto').textContent = `Sua vaga em ${selecionado.nome} está confirmada.`;

  let agendamentoStr = '';
  if (entradaAgendada) {
    const fmtDt = dt => new Date(dt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    agendamentoStr = `<div class="detalhe-linha"><span>Entrada agendada</span><strong>${fmtDt(entradaAgendada)}</strong></div>
                      <div class="detalhe-linha"><span>Saída agendada</span><strong>${fmtDt(saidaAgendada)}</strong></div>`;
  } else {
    agendamentoStr = `<div class="detalhe-linha"><span>Duração estimada</span><strong>${horas}h</strong></div>`;
  }

  $('sucessoDetalhes').innerHTML = `
    <div class="detalhe-linha"><span>Estacionamento</span><strong>${selecionado.nome}</strong></div>
    <div class="detalhe-linha"><span>Veículo</span><strong>${tipo} · ${placa}</strong></div>
    ${agendamentoStr}
    <div class="detalhe-linha"><span>Valor estimado</span><strong>R$ ${fmt(total)}</strong></div>
  `;

  carregar();
  carregarReservas();
}

$('btnFecharSucesso').onclick = fecharModal;

function mostrarErroModal(msg) {
  $('modalErro').textContent = msg;
  $('modalErro').hidden = false;
}


// ═══════════════════════════════════════════
//  AVALIAÇÕES
// ═══════════════════════════════════════════

const modalAv     = $('modalAvaliacao');
let estacAvaliando = null;
let notaSelecionada = 0;

const NOTAS_LABEL = ['', 'Péssimo', 'Ruim', 'Regular', 'Bom', 'Excelente'];

function renderEstrelas(media) {
  const cheia  = Math.floor(media);
  const meia   = media - cheia >= 0.5;
  let s = '';
  for (let i = 1; i <= 5; i++) {
    if (i <= cheia)                 s += '<span class="est-cheia">★</span>';
    else if (i === cheia + 1 && meia) s += '<span class="est-meia">★</span>';
    else                             s += '<span class="est-vazia">★</span>';
  }
  return s;
}

function abrirModalAvaliacao(p) {
  estacAvaliando  = p;
  notaSelecionada = 0;
  $('avaliacaoNomeEstac').textContent = p.nome;
  $('inputComentario').value = '';
  $('avaliacaoErro').hidden  = true;
  $('estrelasLabel').textContent = 'Selecione uma nota';
  document.querySelectorAll('.estrela-btn').forEach(e => e.classList.remove('ativa'));
  carregarAvaliacoes(p.id);
  verificarMinhaAvaliacao(p.id);
  modalAv.classList.add('visivel');
}

$('modalAvaliacaoFechar').onclick = () => modalAv.classList.remove('visivel');
$('modalAvaliacaoOverlay').onclick = () => modalAv.classList.remove('visivel');

// Estrelas interativas
document.querySelectorAll('.estrela-btn').forEach(btn => {
  btn.addEventListener('mouseenter', () => {
    const n = Number(btn.dataset.nota);
    document.querySelectorAll('.estrela-btn').forEach((b, i) => {
      b.classList.toggle('ativa', i < n);
    });
  });
  btn.addEventListener('mouseleave', () => {
    document.querySelectorAll('.estrela-btn').forEach((b, i) => {
      b.classList.toggle('ativa', i < notaSelecionada);
    });
  });
  btn.addEventListener('click', () => {
    notaSelecionada = Number(btn.dataset.nota);
    $('estrelasLabel').textContent = NOTAS_LABEL[notaSelecionada] || '';
    document.querySelectorAll('.estrela-btn').forEach((b, i) => {
      b.classList.toggle('ativa', i < notaSelecionada);
    });
  });
});

async function carregarAvaliacoes(estacId) {
  const lista = $('listaAvaliacoes');
  lista.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Carregando...</p>';
  try {
    const res = await fetch(`${API}/avaliacoes/${estacId}`);
    const data = await res.json();
    if (!data.length) {
      lista.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Nenhuma avaliação ainda.</p>';
      return;
    }
    lista.innerHTML = data.map(a => `
      <div class="avaliacao-item">
        <div class="avaliacao-item-topo">
          <span class="avaliacao-autor">${a.autor}</span>
          <span class="avaliacao-estrelas-mini">${'★'.repeat(a.nota)}${'☆'.repeat(5 - a.nota)}</span>
        </div>
        ${a.comentario ? `<p class="avaliacao-comentario">"${a.comentario}"</p>` : ''}
        <span class="avaliacao-data">${new Date(a.criado_em).toLocaleDateString('pt-BR')}</span>
      </div>
    `).join('');
  } catch {
    lista.innerHTML = '<p style="font-size:12px;color:var(--text-muted)">Erro ao carregar avaliações.</p>';
  }
}

async function verificarMinhaAvaliacao(estacId) {
  try {
    const res  = await fetch(`${API}/avaliacoes/${estacId}/minha?usuario_id=${usuario.id}`);
    const data = await res.json();
    if (data && data.nota) {
      notaSelecionada = data.nota;
      $('inputComentario').value  = data.comentario || '';
      $('estrelasLabel').textContent = `Sua nota atual: ${NOTAS_LABEL[data.nota]}`;
      document.querySelectorAll('.estrela-btn').forEach((b, i) => {
        b.classList.toggle('ativa', i < data.nota);
      });
    }
  } catch { /* silencioso */ }
}

$('btnEnviarAvaliacao').onclick = async () => {
  if (!notaSelecionada) {
    $('avaliacaoErro').textContent = 'Selecione uma nota para enviar.';
    $('avaliacaoErro').hidden = false;
    return;
  }
  $('avaliacaoErro').hidden = true;
  const btn = $('btnEnviarAvaliacao');
  btn.disabled = true; btn.textContent = 'Enviando...';

  try {
    const res = await fetch(`${API}/avaliacoes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuario_id:        usuario.id,
        estacionamento_id: estacAvaliando.id,
        nota:              notaSelecionada,
        comentario:        $('inputComentario').value.trim()
      })
    });
    const data = await res.json();
    if (!res.ok) {
      $('avaliacaoErro').textContent = data.erro || 'Erro ao enviar avaliação.';
      $('avaliacaoErro').hidden = false;
    } else {
      $('estrelasLabel').textContent = '✅ Avaliação enviada! Obrigado.';
      carregarAvaliacoes(estacAvaliando.id);
      carregar(); // Atualiza média no card
    }
  } catch {
    $('avaliacaoErro').textContent = 'Erro de conexão.';
    $('avaliacaoErro').hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Enviar Avaliação';
  }
};


// ═══════════════════════════════════════════
//  ESTACIONAMENTOS
// ═══════════════════════════════════════════

function criarCardEstacionamento(p) {
  const preco    = Number(p.preco_hora) || 0;
  const semVagas = p.vagas_livres <= 0;
  const fav      = isFavorito(p.id);
  const media    = Number(p.media_avaliacoes) || 0;
  const totalAv  = Number(p.total_avaliacoes) || 0;

  const div     = document.createElement('div');
  div.className = 'card-estacionamento' + (semVagas ? ' sem-vagas' : '');
  div.innerHTML = `
    <div class="card-topo">
      <div class="card-pin">
        <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
          <circle cx="12" cy="10" r="3"/>
        </svg>
      </div>
      <div class="card-info">
        <h3>${p.nome}</h3>
        <p>${p.endereco || '–'}</p>
        <div class="card-avaliacao">
          ${media > 0
            ? `<span class="estrelas-mini">${renderEstrelas(media)}</span>
               <span class="media-num">${media.toFixed(1)}</span>
               <span class="media-count">(${totalAv})</span>`
            : `<span class="sem-avaliacao">Sem avaliações</span>`}
        </div>
      </div>
      <div class="card-vagas-col">
        <button class="btn-favorito ${fav ? 'favoritado' : ''}" title="${fav ? 'Remover favorito' : 'Favoritar'}">
          ${fav ? '♥' : '♡'}
        </button>
        <div class="card-vagas ${semVagas ? 'card-vagas-zero' : ''}">${semVagas ? 'Esgotado' : p.vagas_livres + ' vagas'}</div>
        <div class="card-preco">R$ ${fmt(preco)}/h</div>
      </div>
    </div>
    <div class="card-acoes">
      <button class="btn-card-reservar" ${semVagas ? 'disabled title="Sem vagas disponíveis"' : ''}>
        ${semVagas ? 'Indisponível' : 'Reservar'}
      </button>
      <button class="btn-card-avaliar" title="Ver avaliações">
        <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
        Avaliar
      </button>
      <button class="btn-card-rota" title="Traçar rota">
        <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path d="M3 12h18M3 12l4-4M3 12l4 4M21 12l-4-4M21 12l-4 4"/>
        </svg>
        Rota
      </button>
    </div>
  `;

  // Favorito
  div.querySelector('.btn-favorito').onclick = e => {
    e.stopPropagation();
    const agora = toggleFavorito(p.id);
    const btn   = e.currentTarget;
    btn.textContent = agora ? '♥' : '♡';
    btn.classList.toggle('favoritado', agora);
    // Se estiver na aba de favoritos, re-renderiza
    if (!$('abaFavoritos').hidden) renderizarFavoritos();
  };

  div.querySelector('.btn-card-reservar').onclick = e => { e.stopPropagation(); abrirModal(p); };
  div.querySelector('.btn-card-avaliar').onclick  = e => { e.stopPropagation(); abrirModalAvaliacao(p); };
  div.querySelector('.btn-card-rota').onclick      = e => { e.stopPropagation(); iniciarRota(p); };
  div.onclick = () => {
    const lat = Number(p.latitude), lng = Number(p.longitude);
    if (lat && lng) map.flyTo([lat, lng], 16, { duration: 0.8 });
  };

  return div;
}

async function carregar() {
  const lista = $('listaEstacionamentos');
  lista.innerHTML = '<div class="lista-loading"><div class="lista-spinner"></div><span>Carregando...</span></div>';

  let data;
  try {
    const res = await fetch(`${API}/estacionamentos`);
    if (!res.ok) throw new Error('Resposta inválida');
    data = await res.json();
  } catch {
    lista.innerHTML = `
      <div class="empty">
        <div class="empty-icon">
          <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <p>Erro ao carregar</p>
        <span>Verifique a conexão com o servidor.</span>
        <button class="btn-tentar-novamente" onclick="carregar()">Tentar novamente</button>
      </div>`;
    return;
  }

  todosEstacionamentos = data;
  lista.innerHTML = '';
  markers.forEach(m => map.removeLayer(m));
  markers = [];

  data.forEach(p => {
    lista.appendChild(criarCardEstacionamento(p));
    addMarker(p);
  });
}


// ───────── Datas / duração ─────────

function parseDataMySQL(str) {
  if (!str) return null;
  return new Date(str.replace(' ', 'T'));
}

function formatarDuracao(ms) {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}min`;
  return `${m} min`;
}


// ═══════════════════════════════════════════
//  RESERVAS
// ═══════════════════════════════════════════

async function carregarReservas() {
  let data;
  try {
    const res = await fetch(`${API}/reservas?usuario_id=${usuario.id}`);
    if (!res.ok) throw new Error();
    data = await res.json();
  } catch {
    return;
  }

  const div = $('listaReservas');
  div.innerHTML = '';

  // Contador deve refletir só reservas em aberto (ativa/em_andamento).
  // 'concluida' fica na lista por 24h (pra permitir avaliação), mas não deve contar.
  const ativasCount = data.filter(r => r.status === 'ativa' || r.status === 'em_andamento').length;
  $('contadorReservas').textContent = ativasCount;

  if (!data.length) {
    div.innerHTML = `
      <div class="empty">
        <div class="empty-icon">
          <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <rect x="3" y="4" width="18" height="18" rx="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
        </div>
        <p>Nenhuma reserva ainda</p>
        <span>Suas reservas aparecerão aqui.</span>
      </div>`;
    return;
  }

  data.forEach(r => {
    const el          = document.createElement('div');
    const expirada    = r.status === 'expirada';
    const emAndamento = r.status === 'em_andamento';
    const concluida   = r.status === 'concluida';
    const finalizada  = expirada || concluida;

    el.className = 'card-reserva' + (finalizada ? ' card-reserva-expirada' : '');

    let badgeLabel = 'Ativa';
    let badgeExtra = '';
    if (emAndamento)      { badgeLabel = 'Em andamento'; badgeExtra = 'badge-andamento'; }
    else if (concluida)   { badgeLabel = 'Concluída';    badgeExtra = 'badge-concluida'; }
    else if (expirada)    { badgeLabel = 'Expirada';     badgeExtra = 'badge-expirada'; }

    let valorStr = '';
    if (concluida && r.valor_final) {
      valorStr = `<p class="card-valor">R$ ${fmt(r.valor_final)} <span class="card-valor-label">(valor final)</span></p>`;
    } else if (r.valor_total) {
      valorStr = `<p class="card-valor">R$ ${fmt(r.valor_total)} <span class="card-valor-label">(estimado)</span></p>`;
    }

    let tempoStr = '';
    if (emAndamento && r.entrada_em) {
      const decorrido = Date.now() - parseDataMySQL(r.entrada_em).getTime();
      tempoStr = `<p class="card-tempo">Estacionado há ${formatarDuracao(decorrido)}</p>`;
    } else if (concluida && r.entrada_em && r.saida_em) {
      const duracao = parseDataMySQL(r.saida_em).getTime() - parseDataMySQL(r.entrada_em).getTime();
      tempoStr = `<p class="card-tempo">Permaneceu ${formatarDuracao(duracao)}</p>`;
    }

    // Agendamento
    let agendStr = '';
    if (r.entrada_agendada && !emAndamento && !finalizada) {
      const fmtDt = dt => new Date(dt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      agendStr = `<p class="card-agendamento">
        🗓 ${fmtDt(r.entrada_agendada)} → ${fmtDt(r.saida_agendada)}
      </p>`;
    }

    // Botão avaliar após conclusão
    const btnAvaliar = concluida
      ? `<button class="btn-avaliar-reserva" data-estac-id="${r.estacionamento_id}" data-estac-nome="${r.estacionamento_nome}">⭐ Avaliar</button>`
      : '';

    el.innerHTML = `
      <div class="card-reserva-topo">
        <div class="card-reserva-info">
          <h4>${r.estacionamento_nome}</h4>
          <p>${r.nome_cliente} · ${r.tipo_veiculo} · ${r.placa}</p>
          ${valorStr}
          ${tempoStr}
          ${agendStr}
        </div>
        ${!emAndamento && !finalizada ? `
        <button class="btn-remover-reserva" title="Cancelar reserva">
          <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14H6L5 6"/>
            <path d="M10 11v6M14 11v6"/>
            <path d="M9 6V4h6v2"/>
          </svg>
        </button>` : ''}
      </div>
      <span class="badge-ativa ${badgeExtra}">${badgeLabel}</span>
      ${!finalizada ? `
      <div class="card-reserva-acoes">
        ${!emAndamento
          ? `<button class="btn-entrada">Confirmar Entrada</button>`
          : `<button class="btn-saida">Registrar Saída</button>`}
      </div>` : ''}
      ${btnAvaliar}
    `;

    if (!emAndamento && !finalizada) {
      el.querySelector('.btn-remover-reserva').onclick = () => {
        if (!confirm(`Cancelar a reserva em "${r.estacionamento_nome}"?`)) return;
        cancelarReserva(r.id);
      };
      el.querySelector('.btn-entrada').onclick = () => registrarEntrada(r.id);
    }
    if (emAndamento) {
      el.querySelector('.btn-saida').onclick = () => registrarSaida(r.id);
    }
    if (concluida) {
      el.querySelector('.btn-avaliar-reserva').onclick = e => {
        const estacId   = Number(e.currentTarget.dataset.estacId);
        const estacNome = e.currentTarget.dataset.estacNome;
        // Busca o objeto completo ou cria um mínimo
        const estacObj = todosEstacionamentos.find(p => p.id === estacId)
                      || { id: estacId, nome: estacNome };
        abrirModalAvaliacao(estacObj);
      };
    }

    div.appendChild(el);
  });
}

async function registrarEntrada(id) {
  try {
    const res = await fetch(`${API}/reservas/${id}/checkin`, { method: 'POST' });
    if (!res.ok) throw new Error();
  } catch {
    alert('Erro ao registrar entrada. Tente novamente.');
  }
  carregar();
  carregarReservas();
}

async function registrarSaida(id) {
  try {
    const res  = await fetch(`${API}/reservas/${id}/checkout`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error();
    // Após checkout, sugere avaliação
    if (data.estacionamento_id) {
      const estac = todosEstacionamentos.find(p => p.id === data.estacionamento_id)
                 || { id: data.estacionamento_id, nome: 'Estacionamento' };
      setTimeout(() => abrirModalAvaliacao(estac), 600);
    }
  } catch {
    alert('Erro ao registrar saída. Tente novamente.');
  }
  carregar();
  carregarReservas();
}

async function cancelarReserva(id) {
  await fetch(`${API}/reservas/${id}`, { method: 'DELETE' });
  carregar();
  carregarReservas();
}


// ═══════════════════════════════════════════
//  BUSCA
// ═══════════════════════════════════════════

$('inputBusca').addEventListener('input', e => {
  const q = e.target.value.toLowerCase();
  document.querySelectorAll('.card-estacionamento').forEach(card => {
    card.style.display = card.querySelector('h3').textContent.toLowerCase().includes(q) ? '' : 'none';
  });
});


// ═══════════════════════════════════════════
//  SAIR
// ═══════════════════════════════════════════

$('btnSair').onclick = () => {
  localStorage.removeItem('usuario');
  location.href = 'login.html';
};


// ═══════════════════════════════════════════
//  MEU LOCAL
// ═══════════════════════════════════════════

let userMarker  = null;
let userLatLng  = null;
let watchId     = null;
let primeiraFix = true;

function criarOuAtualizarUserMarker(lat, lng) {
  userLatLng = [lat, lng];

  if (userMarker) {
    userMarker.setLatLng(userLatLng);
  } else {
    userMarker = L.marker(userLatLng, {
      icon: L.divIcon({
        className: '',
        html: `<div class="user-pin">
                 <div class="user-pin-ring"></div>
                 <div class="user-pin-core"></div>
               </div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      })
    }).addTo(map);
    userMarker.bindPopup('<b>Você está aqui</b>');
  }

  if (primeiraFix) {
    map.flyTo(userLatLng, 16, { duration: 1 });
    primeiraFix = false;
    $('btnMeuLocal').classList.remove('carregando');
  }

  atualizarBtnRota();
}

function iniciarRastreamentoLocal() {
  if (!navigator.geolocation) return alert('Geolocalização não suportada.');
  $('btnMeuLocal').classList.add('carregando');

  watchId = navigator.geolocation.watchPosition(
    ({ coords }) => criarOuAtualizarUserMarker(coords.latitude, coords.longitude),
    () => {},
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
  );
}

$('btnMeuLocal').onclick = function () {
  if (!userLatLng) return iniciarRastreamentoLocal();
  map.flyTo(userLatLng, 16, { duration: 1 });
};


// ═══════════════════════════════════════════
//  ROTA
// ═══════════════════════════════════════════

let routingControl = null;
let destinoRota    = null;

function atualizarBtnRota() {
  $('btnRota').disabled = !(userLatLng && destinoRota);
}

function iniciarRota(p) {
  if (!Number(p.latitude) || !Number(p.longitude)) {
    return alert('Este estacionamento não possui coordenadas cadastradas.');
  }
  destinoRota = p;
  atualizarBtnRota();
  if (userLatLng) tracarRota();
  else {
    const esperar = setInterval(() => {
      if (userLatLng) { clearInterval(esperar); tracarRota(); }
    }, 500);
    setTimeout(() => clearInterval(esperar), 15000);
  }
}

const OSRM_SERVERS = [
  'https://router.project-osrm.org/route/v1',
  'https://routing.openstreetmap.de/routed-car/route/v1'
];
let osrmServerIndex = 0;

async function testarOSRM(url) {
  const res = await fetch(`${url}/driving/0,0;1,1?overview=false`, { signal: AbortSignal.timeout(5000) });
  return res.ok || res.status === 400;
}

async function getServidorOSRM() {
  for (let i = 0; i < OSRM_SERVERS.length; i++) {
    const idx = (osrmServerIndex + i) % OSRM_SERVERS.length;
    try { await testarOSRM(OSRM_SERVERS[idx]); osrmServerIndex = idx; return OSRM_SERVERS[idx]; } catch {}
  }
  return OSRM_SERVERS[0];
}

function criarControleRota(serviceUrl, origem, destLat, destLng) {
  if (routingControl) { map.removeControl(routingControl); routingControl = null; }

  routingControl = L.Routing.control({
    waypoints: [L.latLng(origem[0], origem[1]), L.latLng(destLat, destLng)],
    routeWhileDragging: false,
    addWaypoints: false,
    fitSelectedRoutes: true,
    show: false,
    collapsible: false,
    lineOptions: {
      styles: [
        { color: '#7c3aed', weight: 5, opacity: 0.85 },
        { color: '#a78bfa', weight: 2, opacity: 0.5, dashArray: '6,8' }
      ],
      extendToWaypoints: true,
      missingRouteTolerance: 0
    },
    createMarker: () => null,
    router: L.Routing.osrmv1({
      serviceUrl,
      language: 'pt',
      requestParameters: { overview: 'full', steps: 'false' }
    })
  }).addTo(map);

  return routingControl;
}

function rotaEncontrada(e) {
  const { totalDistance: dist, totalTime: time } = e.routes[0].summary;
  const distStr = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  const mins    = Math.round(time / 60);
  const timeStr = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}min` : `${mins} min`;
  $('rotaDistancia').textContent   = distStr;
  $('rotaTempo').textContent       = timeStr;
  $('rotaNomeDestino').textContent = destinoRota.nome;
  $('rotaInfo').hidden     = false;
  $('btnLimparRota').hidden = false;
  $('btnRota').hidden       = true;
  resetBtnRota();
}

function resetBtnRota() {
  const btn = $('btnRota');
  btn.disabled = false;
  btn.innerHTML = `<svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="5" r="2"/><path d="M12 7v10"/><path d="M8 17h8"/>
    <circle cx="12" cy="19" r="2"/><path d="M5 5h4M15 5h4"/>
  </svg> Traçar Rota`;
}

async function tracarRota() {
  if (!userLatLng || !destinoRota) return;
  const destLat = Number(destinoRota.latitude);
  const destLng = Number(destinoRota.longitude);

  limparRota(false);

  const btn = $('btnRota');
  btn.disabled    = true;
  btn.textContent = 'Calculando...';

  const serviceUrl = await getServidorOSRM();
  criarControleRota(serviceUrl, userLatLng, destLat, destLng);

  let tentativas = 0;

  routingControl.on('routesfound', rotaEncontrada);
  routingControl.on('routingerror', async () => {
    tentativas++;
    if (tentativas < OSRM_SERVERS.length) {
      osrmServerIndex = (osrmServerIndex + 1) % OSRM_SERVERS.length;
      criarControleRota(OSRM_SERVERS[osrmServerIndex], userLatLng, destLat, destLng);
      routingControl.on('routesfound', rotaEncontrada);
      routingControl.on('routingerror', mostrarErroRota);
    } else {
      mostrarErroRota();
    }
  });
}

function mostrarErroRota() {
  limparRota(false);
  resetBtnRota();
  const info = $('rotaInfo');
  info.classList.add('rota-erro');
  info.hidden = false;
  $('rotaDistancia').textContent   = '–';
  $('rotaTempo').textContent       = '–';
  $('rotaNomeDestino').textContent = 'Serviço de rota indisponível. Tente novamente.';
  setTimeout(() => { info.hidden = true; info.classList.remove('rota-erro'); }, 4000);
}

function limparRota(resetDestino = true) {
  if (routingControl) { map.removeControl(routingControl); routingControl = null; }
  $('rotaInfo').hidden     = true;
  $('rotaInfo').classList.remove('rota-erro');
  $('btnLimparRota').hidden = true;
  $('btnRota').hidden       = false;
  resetBtnRota();
  if (resetDestino) { destinoRota = null; atualizarBtnRota(); }
}

$('btnRota').onclick = () => {
  if (!userLatLng) {
    const esperar = setInterval(() => {
      if (userLatLng) { clearInterval(esperar); if (destinoRota) tracarRota(); }
    }, 500);
    setTimeout(() => clearInterval(esperar), 15000);
  } else if (destinoRota) {
    tracarRota();
  }
};

$('btnLimparRota').onclick = () => limparRota(true);


// ═══════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════

carregar();
carregarReservas();
iniciarRastreamentoLocal();

setInterval(() => {
  carregar();
  carregarReservas();
}, 30 * 1000);