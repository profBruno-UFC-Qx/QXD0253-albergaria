import {
  registrarUsuario,
  fazerLogin,
  verificarAutenticacao,
  protegerPagina,
  redirecionarSeAutenticado,
  obterPaginaAtual,
  obterDestinoPosLogin,
  encerrarSessao,
  atualizarCabecalhoAuth,
} from './auth.js';
import { inicializarFavoritos } from './favoritos.js';
import { inicializarContatoEVisitas } from './contato-visitas.js';
import { inicializarCadastroImovel } from './cadastro-imovel.js';
import { inicializarCadastroAnuncio } from './cadastro-anuncio.js';
import { inicializarMeusImoveis } from './meus-imoveis.js';
import { inicializarEditarImovel } from './editar-imovel.js';
import { inicializarPainel } from './painel.js';
import { inicializarEditarAnuncio } from './editar-anuncio.js';
import { inicializarContatos } from './contato-anunciante.js';
import { inicializarHome } from './index.js';
import { inicializarDetalhes } from './detalhes.js';
import { inicializarPerfil } from './perfil.js';

function ocultarAcoesParaAnunciante(usuario) {
  const ehAnunciante =
    String(usuario?.tipo_perfil ?? '').trim().toUpperCase() === 'ANUNCIANTE';
  if (!ehAnunciante) return;

  const btnFavoritar = document.getElementById('btn-favoritar');
  btnFavoritar?.classList.add('d-none');

  const btnInteresse =
    document.getElementById('btn-interesse') ||
    document.querySelector(
      '[data-bs-target="#painel-interesse"], [aria-controls="painel-interesse"]'
    );
  btnInteresse?.classList.add('d-none');

  if (!btnInteresse && btnFavoritar?.parentElement) {
    for (const btn of btnFavoritar.parentElement.querySelectorAll('button')) {
      if (btn.id !== 'btn-favoritar' && /interesse/i.test(btn.textContent || '')) {
        btn.classList.add('d-none');
      }
    }
  }

  const painelInteresse = document.getElementById('painel-interesse');
  painelInteresse?.classList.add('d-none');
}

document.addEventListener('DOMContentLoaded', async () => {
  const paginaAtual = obterPaginaAtual();

  if (paginaAtual === 'perfil.html') {
    await inicializarPerfil();
    return;
  }

  if (paginaAtual === 'painel.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const conteudoPainel = document.getElementById('conteudo-painel');
    if (conteudoPainel) {
      conteudoPainel.classList.remove('d-none');
    }

    const saudacao = document.getElementById('saudacao-anunciante');
    if (saudacao) {
      saudacao.textContent = `Olá, ${anunciante.nome || anunciante.username}!`;
    }

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }

    await inicializarPainel();
    return;
  }

  if (paginaAtual === 'cadastro-imovel.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }
    inicializarCadastroImovel();
    return;
  }

  if (paginaAtual === 'contatos.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }

    await inicializarContatos();
    return;
  }

  if (paginaAtual === 'login.html' || paginaAtual === 'cadastro.html') {
    const jaLogado = await redirecionarSeAutenticado();
    if (jaLogado) return;
  }

  if (paginaAtual === 'cadastro-anuncio.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }
    inicializarCadastroAnuncio();
    return;
  }

  if (paginaAtual === 'imoveis.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }
    await inicializarMeusImoveis();
    return;
  }

  if (paginaAtual === 'editar-imovel.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }

    inicializarEditarImovel();
    return;
  }

  if (paginaAtual === 'editar-anuncio.html') {
    const anunciante = await protegerPagina({ perfisPermitidos: ['ANUNCIANTE'] });
    if (!anunciante) return;

    const btnLogoutPainel = document.getElementById('btn-logout-painel');
    if (btnLogoutPainel) {
      btnLogoutPainel.addEventListener('click', () => encerrarSessao('./index.html'));
    }
    await inicializarEditarAnuncio();
    return;
  }

  const usuarioAtual = await verificarAutenticacao();
  const ehAnunciante =
    String(usuarioAtual?.tipo_perfil ?? '').trim().toUpperCase() === 'ANUNCIANTE';

  atualizarCabecalhoAuth(usuarioAtual);
  ocultarAcoesParaAnunciante(usuarioAtual);
  await inicializarHome(usuarioAtual);
  await inicializarDetalhes(usuarioAtual);
  if (!ehAnunciante) {
    await inicializarFavoritos(usuarioAtual);
  }
  await inicializarContatoEVisitas(usuarioAtual);

  const formCadastro = document.getElementById('form-cad');
  if (formCadastro) {
    formCadastro.addEventListener('submit', async (e) => {
      e.preventDefault();

      const nome = document.getElementById('txtNome').value;
      const sobrenome = document.getElementById('txtSobrenome').value;
      const username = document.getElementById('txtUsuario').value;
      const email = document.getElementById('txtEmail').value;
      const telefone = document.getElementById('txtTelefone').value;
      const password = document.getElementById('txtSenha').value;
      const tipo_perfil = document.getElementById('rdAnunciante').checked
        ? 'ANUNCIANTE'
        : 'COMUM';

      try {
        await registrarUsuario(nome, sobrenome, username, email, telefone, password, tipo_perfil);
        formCadastro.reset();
        window.location.href = './login.html';
      } catch (error) {
        const warningMessage = document.getElementById("warning-message");
        warningMessage.textContent = `Falha no cadastro: ${error.message}`;
      }
    });
  }

  const formLogin = document.querySelector('form.formulario:not(#form-cad)');
  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();

      const email = document.getElementById('txtUsuario').value;
      const password = document.getElementById('txtSenha').value;

      try {
        const data = await fazerLogin(email, password);
        window.location.href = obterDestinoPosLogin(data.user);
      } catch (error) {
        const warningMessage = document.getElementById("warning-message");
        warningMessage.textContent = `Falha ao Entrar: ${error.message}`;
      }
    });
  }
});