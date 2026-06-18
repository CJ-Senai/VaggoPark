// login.js

const API = 'http://localhost:3000';

const formLogin = document.getElementById('formLogin');
const btnEntrar = document.getElementById('btnEntrar');
const erroEl    = document.getElementById('erro');

function mostrarErro(msg) {
  erroEl.textContent = msg;
  erroEl.hidden = false;
}

function criarConta() {
  window.location.href = 'registro.html';
}


formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = document.getElementById('email').value;
  const senha = document.getElementById('senha').value;

  btnEntrar.disabled    = true;
  btnEntrar.textContent = 'Entrando...';

  try {
    const res  = await fetch(`${API}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha })
    });

    const data = await res.json();

    if (!res.ok) {
      mostrarErro(data.erro);
      return;
    }

    localStorage.setItem('usuario', JSON.stringify(data.usuario));
    window.location.href = data.usuario.admin ? 'admin.html' : 'painel.html';

  } catch (err) {
    mostrarErro('Erro de conexão');
  } finally {
    btnEntrar.disabled    = false;
    btnEntrar.textContent = 'Entrar';
  }
});