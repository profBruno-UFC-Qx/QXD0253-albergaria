import { API, obterToken } from "./auth.js";
import { renderizarMapa, focarOuCriarPontoMapa } from "./mapa.js";

const ORIGEM = API.replace(/\/api\/?$/, "");

const TIPOS_IMOVEL = [
  "Apartamento",
  "Casa",
  "Casa em condomínio",
  "Kitnet / Studio",
  "Loft",
  "Cobertura",
  "Flat / Apart-hotel",
  "Quarto / República",
  "Sala comercial",
  "Ponto comercial / Loja",
  "Galpão / Depósito",
];

function rotuloParaEnum(rotulo) {
  return String(rotulo ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const ENUM_PARA_ROTULO = new Map(
  TIPOS_IMOVEL.map((rotulo) => [rotuloParaEnum(rotulo), rotulo])
);

const cacheGeocodificacao = new Map();
let itensHome = [];
let usuarioEhAnunciante = false;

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

function preencherSelect(select, opcoes, placeholder = null) {
  if (!select) return;
  const fragment = document.createDocumentFragment();

  if (placeholder) {
    fragment.appendChild(
      criarElemento("option", { text: placeholder, attrs: { value: "" } })
    );
  }

  opcoes.forEach(({ value, text }) => {
    fragment.appendChild(
      criarElemento("option", { text, attrs: { value } })
    );
  });

  select.replaceChildren(fragment);
}

function formatarPreco(valor) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(valor) ? 0 : 2,
  }).format(valor);
}

function plural(n, singular, pluralTexto) {
  return `${n} ${Number(n) === 1 ? singular : pluralTexto}`;
}

function formatarTipoEnum(valorEnum) {
  const chave = rotuloParaEnum(valorEnum);
  if (!chave) return "";
  if (ENUM_PARA_ROTULO.has(chave)) return ENUM_PARA_ROTULO.get(chave);
  return chave
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function urlFotoImovel(imovel) {
  const foto = (imovel?.midia ?? []).find((m) => m.mime?.startsWith("image"));
  if (!foto) return "./images/image1.jpeg";
  const url = foto.formats?.thumbnail?.url ?? foto.url;
  if (!url) return "./images/image1.jpeg";
  return url.startsWith("http") ? url : `${ORIGEM}${url}`;
}

function extrairCoordenadas(endereco) {
  const latRaw = endereco?.latitude ?? endereco?.lat;
  const lngRaw = endereco?.longitude ?? endereco?.lng;
  const lat = latRaw != null && latRaw !== "" ? Number(latRaw) : NaN;
  const lng = lngRaw != null && lngRaw !== "" ? Number(lngRaw) : NaN;

  if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
    return { lat, lng };
  }

  return { lat: null, lng: null };
}

function normalizarAnuncio(anuncio) {
  const imovel = anuncio.imovel ?? {};
  const endereco = imovel.endereco ?? {};
  const tipoEnum = rotuloParaEnum(
    imovel.tipo_imovel ?? imovel.tipo ?? imovel.categoria ?? ""
  );
  const bairro = String(endereco.bairro ?? "").trim();
  const cidade = String(endereco.cidade ?? "").trim();
  const estado = String(endereco.estado ?? "CE").trim();
  const rua = String(endereco.rua ?? endereco.logradouro ?? "").trim();
  const coords = extrairCoordenadas(endereco);
  const imovelId = imovel.documentId ?? imovel.id ?? "";
  const anuncioId = anuncio.documentId ?? anuncio.id ?? "";

  return {
    chave: String(imovelId || anuncioId),
    anuncioId,
    imovelId,
    titulo: anuncio.titulo || imovel.nome || "Imóvel",
    nomeImovel: imovel.nome || anuncio.titulo || "Imóvel",
    preco: anuncio.preco != null ? Number(anuncio.preco) : null,
    cidade,
    bairro,
    estado,
    rua,
    tipoEnum,
    tipoLabel: formatarTipoEnum(tipoEnum),
    quartos: Number(imovel.quartos ?? 0),
    banheiros: Number(imovel.banheiros ?? 0),
    metragem: imovel.metragem ?? "",
    foto: urlFotoImovel(imovel),
    lat: coords.lat,
    lng: coords.lng,
  };
}

function preencherFiltroTipo() {
  const select = document.getElementById("tipo");
  if (!select) return;

  const atual = select.value;
  preencherSelect(
    select,
    TIPOS_IMOVEL.map((rotulo) => ({
      value: rotuloParaEnum(rotulo),
      text: rotulo,
    })),
    "Todos os tipos"
  );

  if (atual && [...select.options].some((o) => o.value === atual)) {
    select.value = atual;
  }
}

async function carregarCidadesFiltro(uf) {
  const selCidade = document.getElementById("cidade");
  if (!selCidade) return;

  preencherSelect(selCidade, [], "Todas as cidades");
  if (!uf) return;

  selCidade.disabled = true;
  try {
    const r = await fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${encodeURIComponent(uf)}/municipios?orderBy=nome`
    );
    const cidades = await r.json();
    preencherSelect(
      selCidade,
      cidades.map((c) => ({ value: c.nome, text: c.nome })),
      "Todas as cidades"
    );
  } catch (err) {
    console.error("Erro ao carregar cidades do IBGE:", err);
  } finally {
    selCidade.disabled = false;
  }
}

async function carregarEstadosFiltro() {
  const selEstado = document.getElementById("estado");
  if (!selEstado) return;

  try {
    const r = await fetch(
      "https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome"
    );
    const estados = await r.json();
    preencherSelect(
      selEstado,
      estados.map((e) => ({ value: e.sigla, text: e.nome })),
      "Todos os estados"
    );
    selEstado.value = "";
    await carregarCidadesFiltro("");
  } catch (err) {
    console.error("Erro ao carregar estados do IBGE:", err);
  }
}

function mensagemTabela(tbody, texto) {
  const td = criarElemento(
    "td",
    {
      className: "text-center text-muted py-4",
      text: texto,
      attrs: { colspan: "4" },
    }
  );
  tbody.replaceChildren(criarElemento("tr", {}, [td]));
}

function criarLinhaResultado(item) {
  const img = criarElemento("img", {
    className: "rounded object-fit-cover thumb-resultado",
    attrs: {
      src: item.foto,
      alt: item.nomeImovel,
    },
  });
  const tdFoto = criarElemento("td", {}, [img]);

  const localTexto = [item.bairro, item.cidade].filter(Boolean).join(", ");
  const specsTexto = [
    item.tipoLabel,
    item.quartos ? plural(item.quartos, "quarto", "quartos") : "",
    item.banheiros ? plural(item.banheiros, "banheiro", "banheiros") : "",
    item.metragem ? `${item.metragem} m²` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const tdImovel = criarElemento("td", {}, [
    criarElemento("div", { className: "fw-semibold", text: item.titulo }),
    ...(localTexto
      ? [criarElemento("div", { className: "small text-muted", text: localTexto })]
      : []),
    ...(specsTexto
      ? [criarElemento("div", { className: "small text-secondary", text: specsTexto })]
      : []),
  ]);

  const precoTexto =
    item.preco != null ? `${formatarPreco(item.preco)}/mês` : "Sob consulta";
  const tdValor = criarElemento("td", {
    className: "fw-semibold text-success text-nowrap",
    text: precoTexto,
  });

  const destinoId = item.imovelId || item.anuncioId;
  const linkDetalhes = criarElemento(
    "a",
    {
      className: destinoId
        ? "btn btn-sm btn-success"
        : "btn btn-sm btn-success disabled",
      text: "Ver detalhes",
      attrs: {
        href: destinoId
          ? `./detalhes.html?id=${encodeURIComponent(destinoId)}`
          : "./detalhes.html",
        "aria-disabled": destinoId ? null : "true",
      },
    }
  );

  const botoesAcao = [linkDetalhes];

  if (!usuarioEhAnunciante) {
    const iconeEstrela = criarElemento("i", {
      className: "far fa-star me-1",
      attrs: { "aria-hidden": "true" },
    });

    const btnFavorito = criarElemento(
      "button",
      {
        className: "btn btn-sm btn-outline-success",
        attrs: {
          type: "button",
          "data-btn-favorito": "",
          "data-imovel-id": item.imovelId,
        },
      },
      [iconeEstrela, "Favoritar"]
    );

    botoesAcao.push(btnFavorito);
  }

  const tdAcoes = criarElemento("td", { className: "text-end" }, [
    criarElemento(
      "div",
      { className: "d-inline-flex gap-2 flex-wrap justify-content-end" },
      botoesAcao
    ),
  ]);

  return criarElemento(
    "tr",
    {
      className: "linha-imovel-mapa",
      attrs: {
        "data-chave-mapa": item.chave,
      },
    },
    [tdFoto, tdImovel, tdValor, tdAcoes]
  );
}

function atualizarTituloResultados(quantidade) {
  const titulo = document.getElementById("titulo-resultados");
  if (!titulo) return;
  titulo.textContent = `Resultados (${plural(quantidade, "imóvel", "imóveis")})`;
}

function atualizarMapaResultados(lista) {
  const pontos = lista
    .filter((item) => item.lat != null && item.lng != null)
    .map((item) => ({
      chave: item.chave,
      lat: item.lat,
      lng: item.lng,
      titulo: item.titulo,
      preco: item.preco != null ? `${formatarPreco(item.preco)}/mês` : "",
      bairro: item.bairro,
    }));

  renderizarMapa("map", pontos);
}

async function geocodificarItem(item) {
  if (item.lat != null && item.lng != null) {
    return { lat: item.lat, lng: item.lng };
  }

  const consulta = [item.rua, item.bairro, item.cidade || "Quixadá", item.estado || "CE", "Brasil"]
    .filter(Boolean)
    .join(", ");

  if (!consulta) return null;
  if (cacheGeocodificacao.has(consulta)) {
    return cacheGeocodificacao.get(consulta);
  }

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(consulta)}`;
  const resp = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!resp.ok) return null;

  const dados = await resp.json().catch(() => []);
  if (!Array.isArray(dados) || dados.length === 0) return null;

  const coords = {
    lat: Number(dados[0].lat),
    lng: Number(dados[0].lon),
  };
  if (Number.isNaN(coords.lat) || Number.isNaN(coords.lng)) return null;

  item.lat = coords.lat;
  item.lng = coords.lng;
  cacheGeocodificacao.set(consulta, coords);
  return coords;
}

async function selecionarItemNoMapa(chave) {
  const item = itensHome.find((i) => i.chave === String(chave));
  if (!item) return;

  const pontoBase = {
    chave: item.chave,
    lat: item.lat,
    lng: item.lng,
    titulo: item.titulo,
    preco: item.preco != null ? `${formatarPreco(item.preco)}/mês` : "",
    bairro: item.bairro,
  };

  if (focarOuCriarPontoMapa("map", pontoBase)) return;

  const coords = await geocodificarItem(item);
  if (!coords) return;

  focarOuCriarPontoMapa("map", {
    ...pontoBase,
    lat: coords.lat,
    lng: coords.lng,
  });
}

function renderizarResultados(tbody, lista) {
  atualizarTituloResultados(lista.length);
  atualizarMapaResultados(lista);

  if (lista.length === 0) {
    mensagemTabela(tbody, "Nenhum imóvel encontrado com os filtros selecionados.");
    return;
  }

  const fragment = document.createDocumentFragment();
  lista.forEach((item) => fragment.appendChild(criarLinhaResultado(item)));
  tbody.replaceChildren(fragment);
}

function parseNumeroFiltro(valorRaw) {
  const limpo = String(valorRaw ?? "").trim();
  if (!limpo) return null;
  const num = Number(limpo);
  return Number.isFinite(num) ? num : null;
}

function temAlgumFiltroAtivo() {
  const estado = (document.getElementById("estado")?.value ?? "").trim();
  const cidade = (document.getElementById("cidade")?.value ?? "").trim();
  const bairro = (document.getElementById("bairro")?.value ?? "").trim();
  const tipo = (document.getElementById("tipo")?.value ?? "").trim();
  const precoMin = parseNumeroFiltro(document.getElementById("precoMin")?.value);
  const precoMax = parseNumeroFiltro(document.getElementById("precoMax")?.value);
  const quartos = (document.getElementById("quartos")?.value ?? "").trim();

  return Boolean(
    estado ||
    cidade ||
    bairro ||
    tipo ||
    (precoMin != null && precoMin > 0) ||
    (precoMax != null && precoMax > 0) ||
    quartos
  );
}

function exibirEstadoSemFiltro(tbody) {
  atualizarTituloResultados(0);
  atualizarMapaResultados([]);
  mensagemTabela(tbody, "Selecione ao menos um filtro para visualizar os imóveis.");
}

function aplicarFiltrosHome(tbody) {
  if (!temAlgumFiltroAtivo()) {
    exibirEstadoSemFiltro(tbody);
    return;
  }

  const estadoFiltro = (document.getElementById("estado")?.value ?? "")
    .trim()
    .toUpperCase();
  const cidadeFiltro = (document.getElementById("cidade")?.value ?? "")
    .trim()
    .toLowerCase();
  const bairroFiltro = (document.getElementById("bairro")?.value ?? "")
    .trim()
    .toLowerCase();
  const tipoFiltro = (document.getElementById("tipo")?.value ?? "")
    .trim()
    .toUpperCase();
  const precoMin = parseNumeroFiltro(document.getElementById("precoMin")?.value);
  const precoMax = parseNumeroFiltro(document.getElementById("precoMax")?.value);
  const quartosFiltro = document.getElementById("quartos")?.value ?? "";

  const filtrados = itensHome.filter((item) => {
    if (estadoFiltro && item.estado.toUpperCase() !== estadoFiltro) {
      return false;
    }
    if (cidadeFiltro && item.cidade.toLowerCase() !== cidadeFiltro) {
      return false;
    }
    if (bairroFiltro && !item.bairro.toLowerCase().includes(bairroFiltro)) {
      return false;
    }
    if (tipoFiltro && item.tipoEnum !== tipoFiltro) {
      return false;
    }

    if (precoMin != null && precoMin > 0) {
      if (item.preco == null || item.preco < precoMin) return false;
    }
    if (precoMax != null && precoMax > 0) {
      if (item.preco == null || item.preco > precoMax) return false;
    }

    if (quartosFiltro) {
      if (quartosFiltro === "3" || quartosFiltro === "3+") {
        if (item.quartos < 3) return false;
      } else if (item.quartos !== Number(quartosFiltro)) {
        return false;
      }
    }

    return true;
  });

  renderizarResultados(tbody, filtrados);
}

async function limparFiltrosHome(tbody) {
  const selEstado = document.getElementById("estado");
  if (selEstado) selEstado.value = "";
  await carregarCidadesFiltro("");

  ["bairro", "tipo", "precoMin", "precoMax", "quartos"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  exibirEstadoSemFiltro(tbody);
}

async function buscarAnunciosPublicados() {
  const params = new URLSearchParams();
  params.set("populate[0]", "imovel");
  params.set("populate[1]", "imovel.midia");
  params.set("populate[2]", "imovel.endereco");
  params.set("sort", "createdAt:desc");
  params.set("pagination[pageSize]", "100");

  const headers = {};
  const token = obterToken?.();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(`${API}/anuncios?${params}`, { headers });
  if (!resp.ok) {
    const corpo = await resp.json().catch(() => null);
    throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
  }

  const json = await resp.json();
  const dados = json.data ?? [];

  return dados
    .filter((anuncio) => {
      const statusImovel = String(anuncio.imovel?.status_imovel ?? "")
        .trim()
        .toUpperCase();
      return statusImovel === "ATIVO";
    })
    .map(normalizarAnuncio);
}

export async function inicializarHome(usuarioAtual = null) {
  usuarioEhAnunciante =
    String(usuarioAtual?.tipo_perfil ?? "").trim().toUpperCase() === "ANUNCIANTE";

  const tbody = document.getElementById("tbody-resultados");
  if (!tbody) return;

  preencherFiltroTipo();
  renderizarMapa("map", []);

  const formFiltros = document.getElementById("form-filtros-home");
  if (formFiltros && !formFiltros.dataset.eventosRegistrados) {
    formFiltros.dataset.eventosRegistrados = "true";
    formFiltros.addEventListener("submit", (e) => {
      e.preventDefault();
      aplicarFiltrosHome(tbody);
    });
    document.getElementById("estado")?.addEventListener("change", async (e) => {
      await carregarCidadesFiltro(e.target.value);
      aplicarFiltrosHome(tbody);
    });
    document
      .getElementById("cidade")
      ?.addEventListener("change", () => aplicarFiltrosHome(tbody));
    document
      .getElementById("bairro")
      ?.addEventListener("input", () => aplicarFiltrosHome(tbody));
    document
      .getElementById("tipo")
      ?.addEventListener("change", () => aplicarFiltrosHome(tbody));
    document
      .getElementById("precoMin")
      ?.addEventListener("input", () => aplicarFiltrosHome(tbody));
    document
      .getElementById("precoMax")
      ?.addEventListener("input", () => aplicarFiltrosHome(tbody));
    document
      .getElementById("quartos")
      ?.addEventListener("change", () => aplicarFiltrosHome(tbody));
    document
      .getElementById("btn-limpar-filtros")
      ?.addEventListener("click", () => limparFiltrosHome(tbody));
  }

  if (!tbody.dataset.eventosMapaRegistrados) {
    tbody.dataset.eventosMapaRegistrados = "true";

    tbody.addEventListener("click", async (e) => {
      if (e.target.closest("a, button")) return;
      const linha = e.target.closest("tr[data-chave-mapa]");
      if (!linha) return;
      await selecionarItemNoMapa(linha.dataset.chaveMapa);
    });
  }

  mensagemTabela(tbody, "Carregando imóveis...");

  try {
    itensHome = await buscarAnunciosPublicados();
    await carregarEstadosFiltro();
    exibirEstadoSemFiltro(tbody);
  } catch (err) {
    console.error(err);
    atualizarTituloResultados(0);
    mensagemTabela(tbody, `Não foi possível carregar os imóveis: ${err.message}`);
  }
}