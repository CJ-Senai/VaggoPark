// ════════════════════════════════════════════════════════════
//  VAGGO • Painel Admin
// ════════════════════════════════════════════════════════════

const API = "http://localhost:3000";

// ─── Proteção: só admin entra aqui ───
(function protegerAcessoAdmin() {
  const usuarioLogado = JSON.parse(localStorage.getItem("usuario") || "null");
  if (!usuarioLogado || !usuarioLogado.admin) {
    window.location.href = "login.html";
  }
})();

let reservas = [];
let usuarios = [];
let avaliacoes = [];
let estacionamentos = [];
let dashboard = {};

const TITULOS = {
  dashboard:       { titulo: "Dashboard",        sub: "Visão geral do sistema Vaggo" },
  estacionamentos: { titulo: "Estacionamentos",  sub: "Gerencie os pontos cadastrados na plataforma" },
  reservas:        { titulo: "Reservas",         sub: "Acompanhe e gerencie todas as reservas" },
  usuarios:        { titulo: "Usuários",         sub: "Pessoas cadastradas na plataforma" },
  avaliacoes:      { titulo: "Avaliações",       sub: "Comentários e notas deixados pelos usuários" },
  configuracoes:   { titulo: "Configurações",    sub: "Preferências gerais da plataforma" },
};

const STATUS_RESERVA = {
  ativa:         { label: "Ativa",         cor: "azul" },
  em_andamento:  { label: "Em andamento",  cor: "amber" },
  concluida:     { label: "Concluída",     cor: "verde" },
  cancelada:     { label: "Cancelada",     cor: "vermelho" },
};

document.addEventListener("DOMContentLoaded", () => {
  carregarTudo();
});

// ───────────────────────────── CARREGAMENTO ─────────────────────────────

async function carregarTudo() {
  try {
    await Promise.all([
      carregarDashboard(),
      carregarReservas(),
      carregarUsuarios(),
      carregarAvaliacoes(),
      carregarEstacionamentos(),
    ]);
    renderizarTudo();
  } catch (err) {
    console.error(err);
    mostrarToast("Não foi possível conectar ao servidor. Verifique se a API está rodando.", "erro");
  }
}

async function buscarJSON(caminho) {
  const res = await fetch(`${API}${caminho}`);
  if (!res.ok) throw new Error(`Falha ao buscar ${caminho}`);
  return res.json();
}

async function carregarDashboard() {
  dashboard = await buscarJSON("/admin/dashboard");
}

async function carregarReservas() {
  reservas = await buscarJSON("/admin/reservas");
}

async function carregarUsuarios() {
  usuarios = await buscarJSON("/admin/usuarios");
}

async function carregarAvaliacoes() {
  avaliacoes = await buscarJSON("/admin/avaliacoes");
}

async function carregarEstacionamentos() {
  estacionamentos = await buscarJSON("/estacionamentos");
}

function renderizarTudo() {
  renderKPIs();
  renderGraficoSemana();
  renderAtividadeRecente();
  renderOcupacao();
  renderUltimasReservas();
  renderStatsDB();
  filtrarReservas();
  filtrarUsuarios();
  filtrarEstac();
  renderTabelaAvaliacoes(avaliacoes);
  atualizarBadgeReservas();
}

async function recarregarTudo() {
  const btn = document.querySelector('[onclick="recarregarTudo()"]');
  if (btn) { btn.disabled = true; btn.style.opacity = .6; }
  try {
    await carregarTudo();
    mostrarToast("Dados atualizados com sucesso");
  } catch (err) {
    mostrarToast("Erro ao atualizar os dados", "erro");
  } finally {
    if (btn) { btn.disabled = false; btn.style.opacity = 1; }
  }
}

// ───────────────────────────── HELPERS ─────────────────────────────

function escapeHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatarMoeda(valor) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(valor) || 0);
}

function formatarData(valor) {
  if (!valor) return "—";
  const d = new Date(valor);
  if (isNaN(d)) return "—";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

function formatarDataHora(valor) {
  if (!valor) return "—";
  const d = new Date(valor);
  if (isNaN(d)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

function tempoRelativo(valor) {
  if (!valor) return "—";
  const d = new Date(valor);
  if (isNaN(d)) return "—";
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "agora mesmo";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `há ${diffH}h`;
  const diffD = Math.round(diffH / 24);
  if (diffD === 1) return "ontem";
  return `há ${diffD} dias`;
}

function valorDaReserva(r) {
  return r.valor_final != null ? r.valor_final : r.valor_total;
}

function badgeStatus(status) {
  const info = STATUS_RESERVA[status] || { label: status || "—", cor: "cinza" };
  return `<span class="badge badge-${info.cor}">${escapeHtml(info.label)}</span>`;
}

function estrelasHtml(nota) {
  const n = Math.round(Number(nota) || 0);
  let html = '<span class="estrelas">';
  for (let i = 1; i <= 5; i++) html += i <= n ? "★" : '<span class="vazia">★</span>';
  html += "</span>";
  return html;
}

function mostrarToast(msg, tipo = "ok") {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toastMsg");
  if (!toast || !toastMsg) return;
  toastMsg.textContent = msg;
  toast.classList.toggle("erro", tipo === "erro");
  toast.classList.add("show");
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.remove("show"), 3200);
}

// ───────────────────────────── NAVEGAÇÃO ─────────────────────────────

function navegar(botao) {
  const pagina = botao.dataset.page;

  document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("ativo"));
  botao.classList.add("ativo");

  document.querySelectorAll(".page").forEach((p) => p.classList.remove("ativa"));
  const destino = document.getElementById(`page-${pagina}`);
  if (destino) destino.classList.add("ativa");

  const info = TITULOS[pagina];
  if (info) {
    document.getElementById("pageTitle").textContent = info.titulo;
    document.getElementById("pageSubtitle").textContent = info.sub;
  }
}

function sair() {
  if (!confirm("Deseja realmente sair do painel administrativo?")) return;
  localStorage.removeItem("usuario");
  window.location.href = "login.html";
}

// ───────────────────────────── DASHBOARD ─────────────────────────────

function renderKPIs() {
  const grid = document.getElementById("kpiGrid");
  if (!grid) return;

  const cartoes = [
    {
      label: "Usuários cadastrados",
      valor: dashboard.usuarios ?? 0,
      sub: `${dashboard.reservas ?? 0} reservas no total`,
      cor: "azul",
      icone: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    },
    {
      label: "Estacionamentos",
      valor: dashboard.estacionamentos ?? 0,
      sub: "pontos ativos na plataforma",
      cor: "amber",
      icone: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    },
    {
      label: "Reservas ativas",
      valor: dashboard.reservas_ativas ?? 0,
      sub: "aguardando ou em andamento",
      cor: "verde",
      icone: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    },
    {
      label: "Receita total",
      valor: formatarMoeda(dashboard.receita_total ?? 0),
      sub: `${dashboard.avaliacoes ?? 0} avaliações recebidas`,
      cor: "vermelho",
      icone: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    },
  ];

  grid.innerHTML = cartoes.map((c) => `
    <div class="kpi-card">
      <div class="kpi-head">
        <span class="kpi-label">${c.label}</span>
        <span class="kpi-icon badge-${c.cor}" style="background:var(--${c.cor}-soft); color:var(--${c.cor === "amber" ? "accent-ink" : c.cor});">
          <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">${c.icone}</svg>
        </span>
      </div>
      <div class="kpi-value">${c.valor}</div>
      <div class="kpi-sub">${c.sub}</div>
    </div>
  `).join("");
}

function renderGraficoSemana() {
  const chart = document.getElementById("chartReservasDia");
  const labels = document.getElementById("chartLabels");
  if (!chart || !labels) return;

  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dias.push(d);
  }

  const contagens = dias.map((dia) => {
    return reservas.filter((r) => {
      if (!r.data_hora) return false;
      const d = new Date(r.data_hora);
      return d.toDateString() === dia.toDateString();
    }).length;
  });

  const max = Math.max(...contagens, 1);

  chart.innerHTML = contagens.map((c) => `
    <div class="bar-col">
      <div class="bar" style="height:${Math.max((c / max) * 100, c > 0 ? 6 : 2)}%" title="${c} reserva(s)"></div>
    </div>
  `).join("");

  labels.innerHTML = dias.map((d) => `
    <div class="bar-label">${d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</div>
  `).join("");
}

function renderAtividadeRecente() {
  const feed = document.getElementById("activityFeed");
  if (!feed) return;

  const eventos = [];

  reservas.slice(0, 8).forEach((r) => {
    eventos.push({
      data: r.data_hora,
      cor: "azul",
      texto: `<strong>${escapeHtml(r.nome_cliente || r.usuario_nome)}</strong> reservou em ${escapeHtml(r.estacionamento_nome)}`,
    });
  });

  avaliacoes.slice(0, 8).forEach((a) => {
    eventos.push({
      data: a.criado_em,
      cor: "amber",
      texto: `<strong>${escapeHtml(a.usuario_nome)}</strong> avaliou ${escapeHtml(a.estacionamento_nome)} com ${a.nota}★`,
    });
  });

  eventos.sort((a, b) => new Date(b.data) - new Date(a.data));

  if (!eventos.length) {
    feed.innerHTML = `<div class="tabela-vazia">Nenhuma atividade ainda</div>`;
    return;
  }

  feed.innerHTML = eventos.slice(0, 6).map((e) => `
    <div class="activity-item">
      <div class="activity-dot" style="background:var(--${e.cor === "amber" ? "accent" : e.cor})"></div>
      <div>
        <div class="activity-text">${e.texto}</div>
        <div class="activity-time">${tempoRelativo(e.data)}</div>
      </div>
    </div>
  `).join("");
}

function renderOcupacao() {
  const lista = document.getElementById("ocupacaoLista");
  if (!lista) return;

  if (!estacionamentos.length) {
    lista.innerHTML = `<div class="tabela-vazia">Nenhum estacionamento cadastrado</div>`;
    return;
  }

  lista.innerHTML = estacionamentos.map((e) => {
    const total = Number(e.vagas_total) || 0;
    const livres = Number(e.vagas_livres) || 0;
    const ocupadas = Math.max(total - livres, 0);
    const pct = total > 0 ? Math.min(Math.round((ocupadas / total) * 100), 100) : 0;
    return `
      <div class="ocupacao-item">
        <div class="ocupacao-head">
          <strong>${escapeHtml(e.nome)}</strong>
          <span>${ocupadas}/${total} vagas • ${pct}%</span>
        </div>
        <div class="barra-ocupacao"><div style="width:${pct}%"></div></div>
      </div>
    `;
  }).join("");
}

function renderUltimasReservas() {
  const tabela = document.getElementById("tabelaUltimasReservas");
  if (!tabela) return;
  const tbody = tabela.querySelector("tbody");

  if (!reservas.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="tabela-vazia">Nenhuma reserva ainda</td></tr>`;
    return;
  }

  tbody.innerHTML = reservas.slice(0, 6).map((r) => `
    <tr>
      <td>${escapeHtml(r.nome_cliente || r.usuario_nome)}</td>
      <td class="mute">${escapeHtml(r.estacionamento_nome)}</td>
      <td>${badgeStatus(r.status)}</td>
      <td class="num">${formatarMoeda(valorDaReserva(r))}</td>
    </tr>
  `).join("");
}

function renderStatsDB() {
  const box = document.getElementById("statsDB");
  if (!box) return;

  const linhas = [
    ["Usuários cadastrados", dashboard.usuarios ?? 0],
    ["Estacionamentos", dashboard.estacionamentos ?? 0],
    ["Reservas registradas", dashboard.reservas ?? 0],
    ["Avaliações recebidas", dashboard.avaliacoes ?? 0],
    ["Receita acumulada", formatarMoeda(dashboard.receita_total ?? 0)],
  ];

  box.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:10px">
      ${linhas.map(([label, valor]) => `
        <div style="display:flex; justify-content:space-between; font-size:13px;">
          <span style="color:var(--text-mute)">${label}</span>
          <strong>${valor}</strong>
        </div>
      `).join("")}
    </div>
  `;
}

function atualizarBadgeReservas() {
  const badge = document.getElementById("badgeReservas");
  if (!badge) return;
  const ativas = reservas.filter((r) => r.status === "ativa" || r.status === "em_andamento").length;
  badge.textContent = ativas;
}

// ───────────────────────────── ESTACIONAMENTOS ─────────────────────────────

function filtrarEstac() {
  const termo = (document.getElementById("searchEstac")?.value || "").toLowerCase().trim();
  const filtrados = estacionamentos.filter((e) =>
    (e.nome || "").toLowerCase().includes(termo) || (e.endereco || "").toLowerCase().includes(termo)
  );
  renderEstacGrid(filtrados);
}

function renderEstacGrid(lista) {
  const grid = document.getElementById("estacGrid");
  if (!grid) return;

  if (!lista.length) {
    grid.innerHTML = `<div class="tabela-vazia">Nenhum estacionamento encontrado</div>`;
    return;
  }

  grid.innerHTML = lista.map((e) => {
    const total = Number(e.vagas_total) || 0;
    const livres = Number(e.vagas_livres) || 0;
    const ocupadas = Math.max(total - livres, 0);
    const pct = total > 0 ? Math.min(Math.round((ocupadas / total) * 100), 100) : 0;

    return `
      <div class="estac-card">
        <div class="estac-card-head">
          <div>
            <div class="estac-nome">${escapeHtml(e.nome)}</div>
            <div class="estac-endereco">${escapeHtml(e.endereco || "Endereço não informado")}</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="btn-icon" title="Editar" onclick="abrirModalEditarEstac(${e.id})">
              <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn-icon perigo" title="Excluir" onclick="excluirEstacionamento(${e.id})">
              <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>

        <div class="estac-metricas">
          <div class="estac-metrica">Vagas livres<strong>${livres}/${total}</strong></div>
          <div class="estac-metrica">Preço/hora<strong>${formatarMoeda(e.preco_hora)}</strong></div>
        </div>

        <div class="barra-ocupacao"><div style="width:${pct}%"></div></div>

        <div class="estac-footer">
          <span>${estrelasHtml(e.media_avaliacoes)} ${Number(e.media_avaliacoes || 0).toFixed(1)}</span>
          <span>${e.total_avaliacoes || 0} avaliações</span>
        </div>
      </div>
    `;
  }).join("");
}

async function excluirEstacionamento(id) {
  if (!confirm("Excluir este estacionamento? Esta ação não pode ser desfeita.")) return;
  try {
    const res = await fetch(`${API}/admin/estacionamentos/${id}`, { method: "DELETE" });
    const dados = await res.json();
    if (!res.ok) return mostrarToast(dados.erro || "Erro ao excluir estacionamento", "erro");
    mostrarToast("Estacionamento excluído");
    await carregarEstacionamentos();
    await carregarDashboard();
    renderKPIs();
    renderOcupacao();
    filtrarEstac();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  }
}

// Modal novo estacionamento

function abrirModalNovoEstac() {
  ["novoEstacNome", "novoEstacEndereco", "novoEstacVagas", "novoEstacPreco", "novoEstacLat", "novoEstacLng"]
    .forEach((id) => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("modalNovoEstac")?.classList.add("show");
}

function abrirModalEditarEstac(id) {
  const e = estacionamentos.find((x) => x.id === id);
  if (!e) return mostrarToast("Estacionamento não encontrado", "erro");

  document.getElementById("editEstacId").value = e.id;
  document.getElementById("editEstacNome").value = e.nome || "";
  document.getElementById("editEstacEndereco").value = e.endereco || "";
  document.getElementById("editEstacVagas").value = e.vagas_total || "";
  document.getElementById("editEstacPreco").value = e.preco_hora || "";
  document.getElementById("editEstacLat").value = e.latitude || "";
  document.getElementById("editEstacLng").value = e.longitude || "";

  document.getElementById("modalEditarEstac")?.classList.add("show");
}

async function salvarEdicaoEstac() {
  const id = document.getElementById("editEstacId").value;
  const nome = document.getElementById("editEstacNome").value.trim();
  const endereco = document.getElementById("editEstacEndereco").value.trim();
  const vagas_total = document.getElementById("editEstacVagas").value;
  const preco_hora = document.getElementById("editEstacPreco").value;
  const latitude = document.getElementById("editEstacLat").value.trim() || null;
  const longitude = document.getElementById("editEstacLng").value.trim() || null;

  if (!nome || !endereco || !vagas_total || !preco_hora) {
    mostrarToast("Preencha nome, endereço, vagas e preço por hora", "erro");
    return;
  }
  if (Number(vagas_total) <= 0 || Number(preco_hora) <= 0) {
    mostrarToast("Vagas e preço por hora devem ser maiores que zero", "erro");
    return;
  }

  const btn = document.querySelector('[onclick="salvarEdicaoEstac()"]');
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..."; }

  try {
    const res = await fetch(`${API}/admin/estacionamentos/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, endereco, latitude, longitude, vagas_total, preco_hora }),
    });
    const dados = await res.json();
    if (!res.ok) {
      mostrarToast(dados.erro || "Erro ao editar estacionamento", "erro");
      return;
    }
    mostrarToast("Estacionamento atualizado com sucesso");
    fecharModal("modalEditarEstac");
    await carregarEstacionamentos();
    await carregarDashboard();
    renderKPIs();
    renderOcupacao();
    filtrarEstac();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Salvar alterações"; }
  }
}

function fecharModal(id) {
  document.getElementById(id)?.classList.remove("show");
}

async function salvarNovoEstac() {
  const nome = document.getElementById("novoEstacNome").value.trim();
  const endereco = document.getElementById("novoEstacEndereco").value.trim();
  const vagas_total = document.getElementById("novoEstacVagas").value;
  const preco_hora = document.getElementById("novoEstacPreco").value;
  const latitude = document.getElementById("novoEstacLat").value.trim() || null;
  const longitude = document.getElementById("novoEstacLng").value.trim() || null;

  if (!nome || !endereco || !vagas_total || !preco_hora) {
    mostrarToast("Preencha nome, endereço, vagas e preço por hora", "erro");
    return;
  }
  if (Number(vagas_total) <= 0 || Number(preco_hora) <= 0) {
    mostrarToast("Vagas e preço por hora devem ser maiores que zero", "erro");
    return;
  }

  const btn = document.querySelector('[onclick="salvarNovoEstac()"]');
  if (btn) { btn.disabled = true; btn.textContent = "Salvando..."; }

  try {
    const res = await fetch(`${API}/admin/estacionamentos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, endereco, latitude, longitude, vagas_total, preco_hora }),
    });
    const dados = await res.json();
    if (!res.ok) {
      mostrarToast(dados.erro || "Erro ao cadastrar estacionamento", "erro");
      return;
    }
    mostrarToast("Estacionamento cadastrado com sucesso");
    fecharModal("modalNovoEstac");
    await carregarEstacionamentos();
    await carregarDashboard();
    renderKPIs();
    renderOcupacao();
    filtrarEstac();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Cadastrar"; }
  }
}

// ───────────────────────────── RESERVAS ─────────────────────────────

function filtrarReservas() {
  renderTabelaReservas(obterReservasFiltradas());
}

function obterReservasFiltradas() {
  const termo = (document.getElementById("searchReservas")?.value || "").toLowerCase().trim();
  const status = document.getElementById("filtroStatusReserva")?.value || "";

  return reservas.filter((r) => {
    const correspondeTermo =
      !termo ||
      (r.nome_cliente || "").toLowerCase().includes(termo) ||
      (r.placa || "").toLowerCase().includes(termo) ||
      (r.estacionamento_nome || "").toLowerCase().includes(termo);
    const correspondeStatus = !status || r.status === status;
    return correspondeTermo && correspondeStatus;
  });
}

function renderTabelaReservas(lista) {
  const tbody = document.getElementById("tbodyReservas");
  if (!tbody) return;

  if (!lista.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="tabela-vazia">Nenhuma reserva encontrada</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((r) => `
    <tr>
      <td class="mute">#${r.id}</td>
      <td>${escapeHtml(r.nome_cliente || r.usuario_nome)}</td>
      <td>${escapeHtml(r.estacionamento_nome)}</td>
      <td class="mute">${escapeHtml(r.tipo_veiculo || "—")}</td>
      <td>${escapeHtml(r.placa || "—")}</td>
      <td>${badgeStatus(r.status)}</td>
      <td class="num">${formatarMoeda(valorDaReserva(r))}</td>
      <td class="mute">${formatarDataHora(r.data_hora)}</td>
      <td class="cell-acoes">${acoesReserva(r)}</td>
    </tr>
  `).join("");
}

function acoesReserva(r) {
  if (r.status === "ativa") {
    return `
      <button class="btn btn-ghost btn-sm" onclick="registrarCheckin(${r.id})">Check-in</button>
      <button class="btn-icon perigo" title="Cancelar" onclick="cancelarReserva(${r.id})">
        <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    `;
  }
  if (r.status === "em_andamento") {
    return `<button class="btn btn-primary btn-sm" onclick="registrarCheckout(${r.id})">Check-out</button>`;
  }
  return `<span class="mute">—</span>`;
}

async function registrarCheckin(id) {
  try {
    const res = await fetch(`${API}/reservas/${id}/checkin`, { method: "POST" });
    const dados = await res.json();
    if (!res.ok) return mostrarToast(dados.erro || "Erro ao registrar entrada", "erro");
    mostrarToast("Entrada registrada");
    await carregarReservas();
    await carregarDashboard();
    renderizarTudo();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  }
}

async function registrarCheckout(id) {
  try {
    const res = await fetch(`${API}/reservas/${id}/checkout`, { method: "POST" });
    const dados = await res.json();
    if (!res.ok) return mostrarToast(dados.erro || "Erro ao registrar saída", "erro");
    mostrarToast(`Saída registrada • ${formatarMoeda(dados.valor_final)}`);
    await carregarReservas();
    await carregarDashboard();
    renderizarTudo();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  }
}

async function cancelarReserva(id) {
  if (!confirm("Cancelar esta reserva?")) return;
  try {
    const res = await fetch(`${API}/reservas/${id}`, { method: "DELETE" });
    const dados = await res.json();
    if (!res.ok) return mostrarToast(dados.erro || "Erro ao cancelar reserva", "erro");
    mostrarToast("Reserva cancelada");
    await carregarReservas();
    await carregarDashboard();
    renderizarTudo();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  }
}

function exportarReservasCSV() {
  const lista = obterReservasFiltradas();
  if (!lista.length) return mostrarToast("Não há reservas para exportar", "erro");

  const cabecalho = ["ID", "Cliente", "Estacionamento", "Veículo", "Placa", "Status", "Valor", "Data"];
  const linhas = lista.map((r) => [
    r.id,
    r.nome_cliente || r.usuario_nome || "",
    r.estacionamento_nome || "",
    r.tipo_veiculo || "",
    r.placa || "",
    STATUS_RESERVA[r.status]?.label || r.status || "",
    valorDaReserva(r) ?? 0,
    formatarDataHora(r.data_hora),
  ]);

  const csv = [cabecalho, ...linhas]
    .map((linha) => linha.map((campo) => `"${String(campo).replace(/"/g, '""')}"`).join(";"))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `reservas_vaggo_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  mostrarToast("CSV exportado com sucesso");
}

// ───────────────────────────── USUÁRIOS ─────────────────────────────

function filtrarUsuarios() {
  const termo = (document.getElementById("searchUsuarios")?.value || "").toLowerCase().trim();
  const filtrados = usuarios.filter((u) =>
    (u.nome || "").toLowerCase().includes(termo) || (u.email || "").toLowerCase().includes(termo)
  );
  renderTabelaUsuarios(filtrados);
}

function renderTabelaUsuarios(lista) {
  const tbody = document.getElementById("tbodyUsuarios");
  if (!tbody) return;

  if (!lista.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="tabela-vazia">Nenhum usuário encontrado</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((u) => `
    <tr>
      <td class="mute">#${u.id}</td>
      <td>${escapeHtml(u.nome)}</td>
      <td class="mute">${escapeHtml(u.email)}</td>
      <td class="num">${u.reservas ?? 0}</td>
      <td class="mute">${u.criado_em ? formatarData(u.criado_em) : "—"}</td>
      <td class="cell-acoes">
        <button class="btn-icon perigo" title="Excluir usuário" onclick="excluirUsuario(${u.id}, '${escapeHtml(u.nome)}')">
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </td>
    </tr>
  `).join("");
}

async function excluirUsuario(id, nome) {
  if (!confirm(`Excluir o usuário "${nome}"? Esta ação não pode ser desfeita e removerá todos os dados vinculados.`)) return;
  try {
    const res = await fetch(`${API}/admin/usuarios/${id}`, { method: "DELETE" });
    const dados = await res.json();
    if (!res.ok) return mostrarToast(dados.erro || "Erro ao excluir usuário", "erro");
    mostrarToast("Usuário excluído com sucesso");
    await carregarUsuarios();
    await carregarDashboard();
    renderKPIs();
    renderStatsDB();
    filtrarUsuarios();
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  }
}



function renderTabelaAvaliacoes(lista) {
  const tbody = document.getElementById("tbodyAvaliacoes");
  if (!tbody) return;

  if (!lista.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="tabela-vazia">Nenhuma avaliação registrada</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((a) => `
    <tr>
      <td class="mute">#${a.id}</td>
      <td>${escapeHtml(a.usuario_nome)}</td>
      <td class="mute">${escapeHtml(a.estacionamento_nome)}</td>
      <td>${estrelasHtml(a.nota)}</td>
      <td class="mute">${escapeHtml(a.comentario || "—")}</td>
      <td class="mute">${formatarDataHora(a.criado_em)}</td>
      <td class="cell-acoes">
        <button class="btn-icon perigo" title="Excluir avaliação" onclick="excluirAvaliacao(${a.id})">
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </td>
    </tr>
  `).join("");
}

async function excluirAvaliacao(id) {
  if (!confirm("Excluir esta avaliação?")) return;
  try {
    const res = await fetch(`${API}/admin/avaliacoes/${id}`, { method: "DELETE" });
    const dados = await res.json();
    if (!res.ok) return mostrarToast(dados.erro || "Erro ao excluir avaliação", "erro");
    mostrarToast("Avaliação excluída");
    await carregarAvaliacoes();
    await carregarDashboard();
    renderKPIs();
    renderStatsDB();
    renderTabelaAvaliacoes(avaliacoes);
  } catch (err) {
    mostrarToast("Erro de conexão com o servidor", "erro");
  }
}