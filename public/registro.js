const form = document.getElementById('formCadastro');
const erro = document.getElementById('erro');

form.addEventListener('submit', async (e) => {

  e.preventDefault();

  const nome = document.getElementById('nome').value.trim();
  const email = document.getElementById('email').value.trim();
  const senha = document.getElementById('senha').value;
  const confirmarSenha = document.getElementById('confirmarSenha').value;

  // limpar erro
  erro.hidden = true;
  erro.innerText = '';

  // validar campos
  if (!nome || !email || !senha || !confirmarSenha) {

    erro.hidden = false;
    erro.innerText = 'Preencha todos os campos';

    return;
  }

  // validar senha
  if (senha !== confirmarSenha) {

    erro.hidden = false;
    erro.innerText = 'As senhas não coincidem';

    return;
  }

  try {

    const resposta = await fetch('http://localhost:3000/registro', {

      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        nome,
        email,
        senha
      })

    });

    const dados = await resposta.json();

    // erro backend
    if (!resposta.ok) {

      erro.hidden = false;
      erro.innerText = dados.erro || 'Erro ao cadastrar';

      return;
    }

    // sucesso
    alert('Conta criada com sucesso! Faça login para continuar.');

    // limpar formulário
    form.reset();

    // redirecionar
    window.location.href = 'login.html';

  } catch (err) {

    console.error(err);

    erro.hidden = false;
    erro.innerText = 'Erro ao conectar ao servidor';

  }

});