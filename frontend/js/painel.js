import { API, obterToken } from "./auth.js";
import { STATUS_POR_ACAO, atualizarStatusImovel, irParaDetalhes } from "./acoes-imovel.js";

const STATUS = {
  ATIVO: { texto: "Ativo", classe: "text-bg-success" },
  PAUSADO: { texto: "Pausado", classe: "text-bg-warning" },
  INDISPONIVEL: { texto: "Indisponível", classe: "text-bg-danger" },
  ALUGADO: { texto: "Alugado", classe: "text-bg-primary" },
  DISPONIVEL: { texto: "Disponível", classe: "text-bg-secondary" },
};

const STATUS_TABELA_PAINEL = new Set(["ATIVO", "PAUSADO"]);
const STATUS_ACAO = { ...STATUS_POR_ACAO, disponivel: "DISPONIVEL" };

const formatoMoeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 0,
});

let imoveisComAnuncios = [];

function criarElemento(tag, { className = "", text = "", attrs = {} } = {}, filhos = []) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== "") el.textContent = text;
  for (const [chave, valor] of Object.entries(attrs)) {
    if (valor !== undefined && valor !== null) {
      el.setAttribute(chave, String(valor));
    }
  }
  if (filhos.length > 0) {
    el.append(...filhos);
  }
  return el;
}

async function buscarJson(url, token) {
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    const corpo = await resp.json().catch(() => null);
    throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
  }
  return resp.json();
}

function anuncioAtivoOuPausado(anuncio, imovel) {
  if (!anuncio) return false;

  const estadoAnuncio = String(
    anuncio.status_anuncio ?? anuncio.status ?? ""
  ).toUpperCase();

  if (estadoAnuncio === "ATIVO" || estadoAnuncio === "PAUSADO") {
    return true;
  }

  if (["INATIVO", "ENCERRADO", "ALUGADO", "INDISPONIVEL"].includes(estadoAnuncio)) {
    return false;
  }

  if (anuncio.ativo === true) {
    return ["ATIVO", "PAUSADO"].includes(imovel?.status_imovel);
  }

  if (anuncio.ativo === false) {
    return false;
  }

  return ["ATIVO", "PAUSADO"].includes(imovel?.status_imovel);
}

function anuncioDe(imovel) {
  const anuncios = imovel.anuncios ?? [];
  const relevante = anuncios.find((a) => a.preco != null && anuncioAtivoOuPausado(a, imovel));
  return relevante ?? anuncios.find((a) => a.preco != null) ?? anuncios[0] ?? null;
}

function precoDe(imovel) {
  const anuncio = anuncioDe(imovel);
  return anuncio?.preco != null ? Number(anuncio.preco) : null;
}

function atualizarResumo(imoveis) {
  const elTotalImoveis = document.getElementById("total-imoveis");
  const elTotalAlugados = document.getElementById("total-alugados");
  const elTotalAtivos = document.getElementById("total-anuncios-ativos");

  const totalImoveis = new Set(imoveis.map((i) => i.documentId ?? i.id)).size;
  const totalAlugados = imoveis.filter((i) => i.status_imovel === "ALUGADO").length;

  let totalAnunciosAtivosEPausados = 0;
  for (const imovel of imoveis) {
    if (!STATUS_TABELA_PAINEL.has(imovel.status_imovel)) continue;

    const unicosDoImovel = new Map();
    for (const a of imovel.anuncios ?? []) {
      const chave = a.documentId ?? a.id;
      if (chave != null) unicosDoImovel.set(chave, a);
    }
    totalAnunciosAtivosEPausados += [...unicosDoImovel.values()].filter((a) =>
      anuncioAtivoOuPausado(a, imovel)
    ).length;
  }

  if (elTotalImoveis) elTotalImoveis.textContent = String(totalImoveis);
  if (elTotalAlugados) elTotalAlugados.textContent = String(totalAlugados);
  if (elTotalAtivos) elTotalAtivos.textContent = String(totalAnunciosAtivosEPausados);
}

function mensagemTabela(tbody, texto) {
  const td = criarElemento("td", {
    className: "text-center text-muted py-4",
    text: texto,
    attrs: { colspan: "5" },
  });
  tbody.replaceChildren(criarElemento("tr", {}, [td]));
}

function criarItemAcao(acao, id, iconeClasse, texto, extraClasse = "", attrsExtras = {}) {
  const icone = criarElemento("i", { className: `${iconeClasse} fa-fw me-2` });
  const botao = criarElemento(
    "button",
    {
      className: `dropdown-item ${extraClasse}`.trim(),
      attrs: { type: "button", "data-acao": acao, "data-id": id ?? "", ...attrsExtras },
    },
    [icone, texto]
  );
  return criarElemento("li", {}, [botao]);
}

function criarMenuAcoes(imovel, anuncio) {
  const imovelId = imovel.documentId ?? "";
  const temAnuncio = Boolean(anuncio?.documentId);
  const mostrarVerAnuncio = temAnuncio && STATUS_TABELA_PAINEL.has(imovel.status_imovel);

  const btnToggle = criarElemento("button", {
    className: "btn btn-sm btn-outline-secondary dropdown-toggle",
    attrs: {
      type: "button",
      "data-bs-toggle": "dropdown",
      "aria-expanded": "false",
      "aria-label": "Ações",
    },
  });

  const itemIndisponivel =
    imovel.status_imovel === "INDISPONIVEL"
      ? criarItemAcao("disponivel", imovelId, "fa-solid fa-rotate-left", "Marcar como disponível")
      : criarItemAcao("indisponivel", imovelId, "fa-regular fa-circle-xmark", "Marcar como indisponível");

  const itemAlugado = temAnuncio
    ? imovel.status_imovel === "ALUGADO"
      ? criarItemAcao("disponivel", imovelId, "fa-solid fa-rotate-left", "Marcar como disponível")
      : criarItemAcao("alugado", imovelId, "fa fa-circle-check", "Marcar como alugado")
    : null;

  const itens = [
    criarItemAcao("editar", imovelId, "fa-regular fa-pen-to-square", "Editar imóvel"),
    ...(temAnuncio
      ? [
          criarItemAcao(
            "editar-anuncio",
            anuncio.documentId,
            "fa-regular fa-pen-to-square",
            "Editar anúncio"
          ),
        ]
      : []),
    ...(mostrarVerAnuncio
      ? [criarItemAcao("ver", imovelId, "fa-regular fa-eye", "Ver anúncio")]
      : []),
    itemIndisponivel,
    ...(itemAlugado ? [itemAlugado] : []),
    ...(temAnuncio
      ? [
          criarElemento("li", {}, [criarElemento("hr", { className: "dropdown-divider" })]),
          criarItemAcao(
            "excluir-anuncio",
            anuncio.documentId,
            "fa fa-trash",
            "Excluir anúncio",
            "text-danger",
            { "data-imovel-id": imovelId }
          ),
        ]
      : []),
  ];

  const menu = criarElemento("ul", { className: "dropdown-menu dropdown-menu-end" }, itens);
  return criarElemento("div", { className: "dropdown" }, [btnToggle, menu]);
}

function criarLinhaPainel(imovel) {
  const statusInfo = STATUS[imovel.status_imovel] ?? {
    texto: imovel.status_imovel ?? "—",
    classe: "text-bg-secondary",
  };

  const end = imovel.endereco ?? {};
  const local =
    end.cidade && end.estado
      ? `${end.cidade} – ${end.estado}`
      : end.cidade || end.estado || "—";

  const preco = precoDe(imovel);
  const anuncio = anuncioDe(imovel);
  const textoPreco =
    preco != null
      ? criarElemento("span", { text: `${formatoMoeda.format(preco)}/mês` })
      : criarElemento("span", { className: "text-muted small", text: "Sem anúncio" });

  const badge = criarElemento("span", {
    className: `badge rounded-pill ${statusInfo.classe}`,
    text: statusInfo.texto,
  });

  const tr = criarElemento("tr", {}, [
    criarElemento("td", { text: imovel.nome ?? "—" }),
    criarElemento("td", { text: local }),
    criarElemento("td", {}, [textoPreco]),
    criarElemento("td", {}, [badge]),
    criarElemento("td", {}, [criarMenuAcoes(imovel, anuncio)]),
  ]);

  if (anuncio?.documentId) {
    tr.dataset.anuncioId = anuncio.documentId;
    tr.style.cursor = "pointer";
    tr.style.userSelect = "none";
    tr.title = "Clique duas vezes para editar o anúncio";
  }
  return tr;
}

function renderizarTabelaPainel(tbody, imoveis) {
  if (imoveis.length === 0) {
    mensagemTabela(tbody, "Nenhum imóvel ativo ou pausado no momento.");
    return;
  }

  const fragment = document.createDocumentFragment();
  imoveis.slice(0, 10).forEach((imovel) => {
    fragment.appendChild(criarLinhaPainel(imovel));
  });
  tbody.replaceChildren(fragment);
}

function atualizarPainelVisual(tbody) {
  atualizarResumo(imoveisComAnuncios);
  const imoveisFiltrados = imoveisComAnuncios.filter((imovel) =>
    STATUS_TABELA_PAINEL.has(imovel.status_imovel)
  );
  renderizarTabelaPainel(tbody, imoveisFiltrados);
}

async function buscarAnunciosDoImovel(imovelId, token) {
  const params = new URLSearchParams();
  params.set("filters[imovel][documentId][$eq]", imovelId);
  params.set("status", "draft");
  params.set("pagination[pageSize]", "100");
  const resposta = await buscarJson(`${API}/anuncios?${params}`, token);
  return resposta.data ?? [];
}

async function apagarAnuncio(documentId, token) {
  const resp = await fetch(`${API}/anuncios/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    const corpo = await resp.json().catch(() => null);
    throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
  }
}

async function mudarStatusPainel(tbody, btn, acao, imovelId) {
  const novoStatus = STATUS_ACAO[acao];
  const token = obterToken();
  if (!novoStatus || !token) return;

  const item = imoveisComAnuncios.find((i) => i.documentId === imovelId);
  let anuncios = [];

  if (novoStatus === "ALUGADO") {
    try {
      anuncios = await buscarAnunciosDoImovel(imovelId, token);
    } catch (err) {
      console.error(err);
      alert(`Não foi possível verificar os anúncios do imóvel: ${err.message}`);
      return;
    }

    if (anuncios.length > 0) {
      const mensagem =
        anuncios.length === 1
          ? "Ao marcar como alugado, o anúncio deste imóvel será apagado. Deseja continuar?"
          : `Ao marcar como alugado, os ${anuncios.length} anúncios deste imóvel serão apagados. Deseja continuar?`;
      if (!confirm(mensagem)) return;
    }
  }

  btn.disabled = true;
  try {
    await atualizarStatusImovel(imovelId, novoStatus);
    if (item) item.status_imovel = novoStatus;

    if (anuncios.length > 0) {
      const resultados = await Promise.allSettled(
        anuncios.map((a) => apagarAnuncio(a.documentId, token))
      );
      const falhas = resultados.filter((r) => r.status === "rejected");

      if (item) item.anuncios = [];
      if (falhas.length > 0) {
        console.error(falhas);
        alert(
          `O imóvel foi marcado como alugado, mas ${falhas.length} anúncio(s) não puderam ser apagados: ${falhas[0].reason?.message ?? "erro desconhecido"}`
        );
      }
    }

    atualizarPainelVisual(tbody);
  } catch (err) {
    console.error(err);
    alert(`Não foi possível atualizar o status: ${err.message}`);
    btn.disabled = false;
  }
}

async function confirmarExclusaoAnuncio(tbody, btn, anuncioId, imovelId) {
  const token = obterToken();
  if (!token) return;

  const item = imoveisComAnuncios.find((i) => i.documentId === imovelId);
  const anuncio = item?.anuncios?.find((a) => a.documentId === anuncioId);
  const titulo = anuncio?.titulo ? ` "${anuncio.titulo}"` : "";

  if (!confirm(`Tem certeza que deseja excluir o anúncio${titulo}?`)) return;

  btn.disabled = true;
  try {
    await apagarAnuncio(anuncioId, token);

    if (item) {
      item.anuncios = (item.anuncios ?? []).filter((a) => a.documentId !== anuncioId);
      if (item.anuncios.length === 0 && STATUS_TABELA_PAINEL.has(item.status_imovel)) {
        await atualizarStatusImovel(imovelId, "DISPONIVEL");
        item.status_imovel = "DISPONIVEL";
      }
    }

    atualizarPainelVisual(tbody);
  } catch (err) {
    console.error(err);
    alert(`Não foi possível excluir o anúncio: ${err.message}`);
    btn.disabled = false;
  }
}

export async function inicializarPainel() {
  const tbody = document.getElementById("tbody-painel");
  if (!tbody) return;

  if (!tbody.dataset.eventosRegistrados) {
    tbody.dataset.eventosRegistrados = "true";

    tbody.addEventListener("dblclick", (e) => {
      if (e.target.closest(".dropdown")) return;
      const linha = e.target.closest("tr[data-anuncio-id]");
      if (!linha) return;
      window.location.href = `./editar-anuncio.html?id=${encodeURIComponent(linha.dataset.anuncioId)}`;
    });

    tbody.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-acao]");
      if (!btn || !btn.dataset.id) return;
      const { acao, id, imovelId } = btn.dataset;

      if (acao === "editar") {
        window.location.href = `./editar-imovel.html?id=${encodeURIComponent(id)}`;
      } else if (acao === "editar-anuncio") {
        window.location.href = `./editar-anuncio.html?id=${encodeURIComponent(id)}`;
      } else if (acao === "ver") {
        irParaDetalhes(id);
      } else if (acao === "excluir-anuncio") {
        await confirmarExclusaoAnuncio(tbody, btn, id, imovelId);
      } else if (STATUS_ACAO[acao]) {
        await mudarStatusPainel(tbody, btn, acao, id);
      }
    });
  }

  const token = obterToken();
  if (!token) return;

  mensagemTabela(tbody, "Carregando...");

  try {
    const me = await buscarJson(`${API}/users/me?populate=anunciante`, token);
    const anuncianteId = me.anunciante?.documentId;

    if (!anuncianteId) {
      atualizarResumo([]);
      mensagemTabela(tbody, "Seu usuário ainda não está vinculado a um anunciante.");
      return;
    }

    const paramsImoveis = new URLSearchParams();
    paramsImoveis.set("filters[anunciante][documentId][$eq]", anuncianteId);
    paramsImoveis.set("populate[0]", "endereco");
    paramsImoveis.set("populate[1]", "anuncios");
    paramsImoveis.set("sort", "createdAt:desc");
    paramsImoveis.set("status", "draft");
    paramsImoveis.set("pagination[pageSize]", "100");

    const paramsAnuncios = new URLSearchParams();
    paramsAnuncios.set("filters[imovel][anunciante][documentId][$eq]", anuncianteId);
    paramsAnuncios.set("populate[0]", "imovel");
    paramsAnuncios.set("status", "draft");
    paramsAnuncios.set("pagination[pageSize]", "100");

    const [respImoveis, respAnuncios] = await Promise.all([
      buscarJson(`${API}/imovels?${paramsImoveis}`, token),
      buscarJson(`${API}/anuncios?${paramsAnuncios}`, token).catch(() => ({ data: [] })),
    ]);

    const imoveis = respImoveis.data ?? [];
    const anuncios = respAnuncios.data ?? [];

    const anunciosPorImovel = new Map();
    for (const anuncio of anuncios) {
      const imovelDocId = anuncio.imovel?.documentId;
      if (!imovelDocId) continue;
      if (!anunciosPorImovel.has(imovelDocId)) {
        anunciosPorImovel.set(imovelDocId, []);
      }
      anunciosPorImovel.get(imovelDocId).push(anuncio);
    }

    imoveisComAnuncios = imoveis.map((imovel) => {
      const vinculados = anunciosPorImovel.get(imovel.documentId);
      if (vinculados && vinculados.length > 0) {
        return { ...imovel, anuncios: vinculados };
      }
      return imovel;
    });

    atualizarPainelVisual(tbody);
  } catch (err) {
    console.error(err);
    mensagemTabela(tbody, `Não foi possível carregar os dados: ${err.message}`);
  }
}