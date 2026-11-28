import { API, obterToken } from "./auth.js";
import { renderizarMapa } from "./mapa.js";

const ORIGEM = API.replace(/\/api\/?$/, "");

const ROTULOS_TIPO = {
  APARTAMENTO: "Apartamento",
  CASA: "Casa",
  CASA_EM_CONDOMINIO: "Casa em condomínio",
  CASA_CONDOMINIO: "Casa em condomínio",
  KITNET_STUDIO: "Kitnet / Studio",
  KITNET: "Kitnet / Studio",
  LOFT: "Loft",
  COBERTURA: "Cobertura",
  FLAT_APART_HOTEL: "Flat / Apart-hotel",
  QUARTO_REPUBLICA: "Quarto / República",
  SALA_COMERCIAL: "Sala comercial",
  PONTO_COMERCIAL_LOJA: "Ponto comercial / Loja",
  GALPAO_DEPOSITO: "Galpão / Depósito",
};

const STATUS = {
  ATIVO: { texto: "Ativo", classe: "text-bg-success" },
  PAUSADO: { texto: "Pausado", classe: "text-bg-warning" },
  INDISPONIVEL: { texto: "Indisponível", classe: "text-bg-danger" },
  ALUGADO: { texto: "Alugado", classe: "text-bg-primary" },
  DISPONIVEL: { texto: "Disponível", classe: "text-bg-secondary" },
};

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

function formatarPreco(valor) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: Number.isInteger(valor) ? 0 : 2,
  }).format(valor);
}

function formatarData(iso) {
  if (!iso) return "";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleDateString("pt-BR");
}

function plural(n, singular, pluralTexto) {
  return `${n} ${Number(n) === 1 ? singular : pluralTexto}`;
}

function formatarTipoEnum(valor) {
  const chave = String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_");
  if (!chave) return "";
  if (ROTULOS_TIPO[chave]) return ROTULOS_TIPO[chave];
  return chave
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function obterInfoStatus(statusBruto) {
  const chave = String(statusBruto ?? "").trim().toUpperCase();
  if (!chave) return null;
  return STATUS[chave] ?? null;
}

function extrairTextoBlocks(descricao) {
  if (!descricao) return "";
  if (typeof descricao === "string") return descricao.trim();
  if (!Array.isArray(descricao)) return "";

  const coletar = (nos) =>
    nos
      .map((no) => {
        if (!no || typeof no !== "object") return "";
        if (typeof no.text === "string") return no.text;
        if (Array.isArray(no.children)) return coletar(no.children);
        return "";
      })
      .join("");

  return descricao
    .map((bloco) => coletar(bloco?.children ?? []).trim())
    .filter(Boolean)
    .join("\n");
}

function normalizarUrlMidia(midia) {
  const url = midia?.formats?.large?.url ?? midia?.formats?.medium?.url ?? midia?.url;
  if (!url) return null;
  return url.startsWith("http") ? url : `${ORIGEM}${url}`;
}

function extrairUrlsFotos(imovel) {
  const imagens = (imovel?.midia ?? [])
    .filter((m) => m.mime?.startsWith("image"))
    .map(normalizarUrlMidia)
    .filter(Boolean);

  return imagens.length > 0 ? imagens : ["./images/image2.jpeg"];
}

function exibirAlerta(texto, tipo = "danger") {
  const alerta = document.getElementById("alerta-detalhes");
  if (!alerta) return;
  alerta.className = `alert alert-${tipo}`;
  alerta.textContent = texto;
  alerta.classList.remove("d-none");
}

function aplicarVisibilidadePorPerfil(usuarioAtual) {
  const ehAnunciante =
    String(usuarioAtual?.tipo_perfil ?? "").trim().toUpperCase() === "ANUNCIANTE";
  if (!ehAnunciante) return;

  const btnFavoritar = document.getElementById("btn-favoritar");
  const btnInteresse =
    document.getElementById("btn-interesse") ||
    document.querySelector(
      '[data-bs-target="#painel-interesse"], [aria-controls="painel-interesse"]'
    );

  btnFavoritar?.classList.add("d-none");
  btnInteresse?.classList.add("d-none");

  if (!btnInteresse && btnFavoritar?.parentElement) {
    for (const btn of btnFavoritar.parentElement.querySelectorAll("button")) {
      if (btn.id !== "btn-favoritar" && /interesse/i.test(btn.textContent || "")) {
        btn.classList.add("d-none");
      }
    }
  }

  const painelInteresse = document.getElementById("painel-interesse");
  painelInteresse?.classList.add("d-none");
}

function abrirModalGaleria(urls, indiceInicial, nomeImovel) {
  const modalEl = document.getElementById("modal-galeria-imovel");
  const tituloEl = document.getElementById("modal-galeria-titulo");
  const fotoAtivaEl = document.getElementById("modal-galeria-foto-ativa");
  const miniaturasEl = document.getElementById("modal-galeria-miniaturas");

  if (!modalEl || !fotoAtivaEl || !miniaturasEl || !window.bootstrap?.Modal) {
    return;
  }

  const indiceSeguro =
    indiceInicial >= 0 && indiceInicial < urls.length ? indiceInicial : 0;

  if (tituloEl) {
    tituloEl.textContent = `Fotos — ${nomeImovel} (${urls.length})`;
  }

  fotoAtivaEl.src = urls[indiceSeguro];
  fotoAtivaEl.alt = `Foto ${indiceSeguro + 1} de ${urls.length} - ${nomeImovel}`;

  const botoesMini = urls.map((url, idx) => {
    const img = criarElemento("img", {
      className: "img-fluid rounded img-modal-thumb",
      attrs: {
        src: url,
        alt: `Miniatura ${idx + 1} - ${nomeImovel}`,
      },
    });

    const btn = criarElemento(
      "button",
      {
        className: `btn p-0 border ${
          idx === indiceSeguro ? "border-success border-2" : "border-light"
        }`,
        attrs: { type: "button", "aria-label": `Ver foto ${idx + 1}` },
      },
      [img]
    );

    btn.addEventListener("click", () => {
      fotoAtivaEl.src = url;
      fotoAtivaEl.alt = `Foto ${idx + 1} de ${urls.length} - ${nomeImovel}`;
      for (const outro of miniaturasEl.querySelectorAll("button")) {
        outro.classList.remove("border-success", "border-2");
        outro.classList.add("border-light");
      }
      btn.classList.remove("border-light");
      btn.classList.add("border-success", "border-2");
    });

    return criarElemento("div", { className: "col" }, [btn]);
  });

  miniaturasEl.replaceChildren(...botoesMini);
  window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function renderizarGaleria(urls, nomeImovel) {
  const fotoPrincipal = document.getElementById("foto-principal");
  const galeriaSecundaria = document.getElementById("galeria-secundaria");
  if (!fotoPrincipal || !galeriaSecundaria) return;

  let indiceAtual = 0;
  fotoPrincipal.src = urls[0];
  fotoPrincipal.alt = `Foto principal - ${nomeImovel}`;

  fotoPrincipal.onclick = () => {
    abrirModalGaleria(urls, indiceAtual, nomeImovel);
  };

  if (urls.length <= 1) {
    galeriaSecundaria.replaceChildren();
    return;
  }

  const demaisFotos = urls.slice(1);
  const temExcesso = demaisFotos.length > 3;
  const fotosLaterais = temExcesso ? demaisFotos.slice(0, 2) : demaisFotos.slice(0, 3);

  const cardsLaterais = fotosLaterais.map((url, idxLateral) => {
    const indiceOriginal = idxLateral + 1;
    const img = criarElemento("img", {
      className: "img-exibicao rounded",
      attrs: {
        src: url,
        alt: `Foto ${indiceOriginal + 1} - ${nomeImovel}`,
      },
    });

    img.addEventListener("click", () => {
      indiceAtual = indiceOriginal;
      fotoPrincipal.src = url;
      fotoPrincipal.alt = `Foto ${indiceOriginal + 1} - ${nomeImovel}`;
    });

    return criarElemento("div", { className: "col" }, [img]);
  });

  if (temExcesso) {
    const fotoExtra = demaisFotos[2];
    const restantes = urls.length - 3;

    const imgFundo = criarElemento("img", {
      className: "rounded img-galeria-mais",
      attrs: {
        src: fotoExtra,
        alt: `Mais fotos - ${nomeImovel}`,
      },
    });

    const rotuloMais = criarElemento("span", {
      className:
        "position-absolute top-50 start-50 translate-middle text-white fw-bold small text-center px-2 rotulo-galeria-mais",
      text: `+${restantes} fotos\nVer galeria`,
    });

    const btnModal = criarElemento(
      "button",
      {
        className: "btn p-0 border-0 rounded btn-galeria-mais",
        attrs: {
          type: "button",
          "aria-label": `Abrir modal com todas as ${urls.length} fotos`,
        },
      },
      [imgFundo, rotuloMais]
    );

    btnModal.addEventListener("click", () => {
      abrirModalGaleria(urls, 2, nomeImovel);
    });

    cardsLaterais.push(criarElemento("div", { className: "col" }, [btnModal]));
  }

  galeriaSecundaria.replaceChildren(...cardsLaterais);
}

function criarLinhaTabela(rotulo, valor) {
  const th = criarElemento("th", {
    className: "table-light text-secondary fw-semibold w-25",
    text: rotulo,
    attrs: { scope: "row" },
  });
  const td = criarElemento("td", {
    text:
      valor !== undefined && valor !== null && String(valor).trim() !== ""
        ? String(valor)
        : "Não informado",
  });
  return criarElemento("tr", {}, [th, td]);
}

function criarSecaoTabela(titulo) {
  const th = criarElemento("th", {
    className: "bg-success-subtle text-success fw-bold",
    text: titulo,
    attrs: { colspan: "2" },
  });
  return criarElemento("tr", {}, [th]);
}

function preencherDadosAnunciante(anunciante) {
  if (!anunciante) return;

  const nomeEl = document.getElementById("anunciante-nome");
  const telTextoEl = document.getElementById("anunciante-telefone-texto");
  const btnWhats = document.getElementById("btn-whatsapp-anunciante");
  const btnTel = document.getElementById("btn-telefone-anunciante");
  const avisoSemTel = document.getElementById("aviso-sem-telefone");

  const usuarioVinculado = anunciante.usuario ?? anunciante.user ?? {};
  const nomeAnunciante = String(
    anunciante.nome ?? usuarioVinculado.nome ?? usuarioVinculado.username ?? ""
  ).trim();

  if (nomeEl && nomeAnunciante) {
    nomeEl.textContent = nomeAnunciante;
  }

  const telefone = String(
    anunciante.telefone ?? usuarioVinculado.telefone ?? ""
  ).trim();
  const digitos = telefone.replace(/\D/g, "");

  if (telefone && digitos.length >= 8) {
    if (telTextoEl) telTextoEl.textContent = telefone;
    avisoSemTel?.classList.add("d-none");

    const ddi = digitos.startsWith("55") ? digitos : `55${digitos}`;
    if (btnWhats) {
      btnWhats.href = `https://wa.me/${ddi}`;
      btnWhats.classList.remove("d-none");
    }
    if (btnTel) {
      btnTel.href = `tel:+${ddi}`;
      btnTel.classList.remove("d-none");
    }
  }
}

async function buscarImovelPorReferencia(refImovel, anuncio, headers) {
  const params = new URLSearchParams();
  params.set("populate[0]", "midia");
  params.set("populate[1]", "endereco");
  params.set("populate[2]", "anunciante");
  params.set("populate[3]", "anuncios");
  params.set("populate[4]", "anunciante.usuario");
  params.set("populate[5]", "anunciante.user");
  params.set("pagination[pageSize]", "100");

  const resp = await fetch(`${API}/imovels?${params}`, { headers });
  if (!resp.ok) return null;

  const json = await resp.json();
  const lista = json.data ?? [];

  if (refImovel) {
    const alvo = String(refImovel);
    const encontrado = lista.find(
      (item) => String(item.documentId) === alvo || String(item.id) === alvo
    );
    if (encontrado) return encontrado;
  }

  if (anuncio) {
    const anuncioDocId = String(anuncio.documentId ?? "");
    const anuncioId = String(anuncio.id ?? "");
    const vinculado = lista.find((item) =>
      (item.anuncios ?? []).some(
        (a) =>
          (anuncioDocId && String(a.documentId) === anuncioDocId) ||
          (anuncioId && String(a.id) === anuncioId)
      )
    );
    if (vinculado) return vinculado;
  }

  return null;
}

async function buscarDadosDetalhes(idParam) {
  const headers = {};
  const token = obterToken?.();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const paramsAnuncio = new URLSearchParams();
  paramsAnuncio.set("filters[$or][0][documentId][$eq]", idParam);
  paramsAnuncio.set("filters[$or][1][id][$eq]", idParam);
  paramsAnuncio.set("populate[0]", "imovel");
  paramsAnuncio.set("populate[1]", "imovel.midia");
  paramsAnuncio.set("populate[2]", "imovel.endereco");
  paramsAnuncio.set("populate[3]", "imovel.anunciante");

  const respAnuncio = await fetch(`${API}/anuncios?${paramsAnuncio}`, { headers });
  if (respAnuncio.ok) {
    const jsonAnuncio = await respAnuncio.json();
    const anuncio = (jsonAnuncio.data ?? [])[0];
    if (anuncio) {
      const refImovel =
        anuncio.imovel?.documentId ?? anuncio.imovel?.id ?? anuncio.imovel ?? null;
      const imovelBuscado = await buscarImovelPorReferencia(refImovel, anuncio, headers);
      return {
        imovel: imovelBuscado ?? anuncio.imovel ?? {},
        anuncio,
      };
    }
  }

  const imovelDireto = await buscarImovelPorReferencia(idParam, null, headers);
  if (imovelDireto) {
    const anuncios = Array.isArray(imovelDireto.anuncios) ? imovelDireto.anuncios : [];
    return {
      imovel: imovelDireto,
      anuncio: anuncios[0] ?? null,
    };
  }

  return null;
}

export async function inicializarDetalhes(usuarioAtual = null) {
  aplicarVisibilidadePorPerfil(usuarioAtual);

  const tbody = document.getElementById("tbody-detalhes-imovel");
  if (!tbody) return;

  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");

  if (!id) {
    exibirAlerta(
      "Nenhum imóvel foi selecionado. Volte para a página inicial para escolher um imóvel.",
      "warning"
    );
    tbody.replaceChildren(
      criarLinhaTabela("Aviso", "Identificador do imóvel não informado na URL.")
    );
    renderizarMapa("map-detalhes", []);
    return;
  }

  try {
    const resultado = await buscarDadosDetalhes(id);
    if (
      !resultado ||
      (!resultado.imovel?.id && !resultado.imovel?.documentId && !resultado.anuncio)
    ) {
      exibirAlerta("Imóvel ou anúncio não encontrado.", "warning");
      tbody.replaceChildren(
        criarLinhaTabela("Aviso", "Não encontramos registros para este imóvel.")
      );
      renderizarMapa("map-detalhes", []);
      return;
    }

    const { imovel, anuncio } = resultado;
    const endereco = imovel.endereco ?? {};
    const imovelDocId = String(imovel.documentId ?? imovel.id ?? "");
    const tituloExibicao = anuncio?.titulo || imovel.nome || "Imóvel";

    if (imovelDocId && id !== imovelDocId) {
      const novaUrl = new URL(window.location.href);
      novaUrl.searchParams.set("id", imovelDocId);
      window.history.replaceState({}, "", novaUrl);
    }

    document.title = `${tituloExibicao} | Albergaria`;

    const tituloEl = document.getElementById("detalhe-titulo");
    if (tituloEl) tituloEl.textContent = tituloExibicao;

    const localizacaoTexto = [
      endereco.bairro,
      [endereco.cidade, endereco.estado].filter(Boolean).join(" - "),
    ]
      .filter(Boolean)
      .join(", ");
    const locEl = document.getElementById("detalhe-localizacao");
    if (locEl) locEl.textContent = localizacaoTexto || "Localização não informada";

    const precoEl = document.getElementById("detalhe-preco");
    const precoFormatado =
      anuncio?.preco != null
        ? `${formatarPreco(Number(anuncio.preco))}/mês`
        : "Valor sob consulta";
    if (precoEl) precoEl.textContent = precoFormatado;

    const infoStatusImovel = obterInfoStatus(imovel.status_imovel);
    const statusBadge = document.getElementById("detalhe-status-badge");
    if (statusBadge && infoStatusImovel) {
      statusBadge.textContent = infoStatusImovel.texto;
      statusBadge.className = `badge rounded-pill ${infoStatusImovel.classe}`;
      statusBadge.classList.remove("d-none");
    }

    const btnFavoritar = document.getElementById("btn-favoritar");
    if (btnFavoritar && imovelDocId) {
      btnFavoritar.setAttribute("data-imovel-id", imovelDocId);
    }

    preencherDadosAnunciante(imovel.anunciante);

    renderizarGaleria(extrairUrlsFotos(imovel), imovel.nome || tituloExibicao);

    const enderecoCompleto = [
      endereco.logradouro ?? endereco.rua,
      endereco.numero ? `nº ${endereco.numero}` : "",
      endereco.complemento,
      endereco.bairro,
      [endereco.cidade, endereco.estado].filter(Boolean).join(" - "),
      endereco.cep ? `CEP: ${endereco.cep}` : "",
    ]
      .filter(Boolean)
      .join(", ");

    const linhas = [
      criarSecaoTabela("Dados do Imóvel"),
      criarLinhaTabela("Nome do imóvel", imovel.nome),
      criarLinhaTabela("Tipo", formatarTipoEnum(imovel.tipo_imovel)),
      criarLinhaTabela("Endereço", enderecoCompleto),
      criarLinhaTabela(
        "Quartos",
        imovel.quartos != null ? plural(imovel.quartos, "quarto", "quartos") : ""
      ),
      criarLinhaTabela(
        "Banheiros",
        imovel.banheiros != null
          ? plural(imovel.banheiros, "banheiro", "banheiros")
          : ""
      ),
      criarLinhaTabela(
        "Área / Metragem",
        imovel.metragem != null && imovel.metragem !== ""
          ? `${imovel.metragem} m²`
          : ""
      ),
      criarLinhaTabela(
        "Status do imóvel",
        infoStatusImovel?.texto ?? imovel.status_imovel
      ),
    ];

    if (anuncio) {
      linhas.push(
        criarSecaoTabela("Dados do Anúncio"),
        criarLinhaTabela("Título do anúncio", anuncio.titulo),
        criarLinhaTabela("Valor do aluguel", precoFormatado),
        criarLinhaTabela(
          "Início da publicação",
          formatarData(anuncio.inicio_publicacao ?? anuncio.publishedAt)
        ),
        criarLinhaTabela("Descrição", extrairTextoBlocks(anuncio.descricao))
      );
    }

    tbody.replaceChildren(...linhas);

    const lat = Number(endereco.latitude ?? endereco.lat);
    const lng = Number(endereco.longitude ?? endereco.lng);
    const pontosMapa =
      !Number.isNaN(lat) && !Number.isNaN(lng)
        ? [
            {
              chave: imovelDocId,
              lat,
              lng,
              titulo: tituloExibicao,
              preco: anuncio?.preco != null ? precoFormatado : "",
              bairro: endereco.bairro ?? "",
            },
          ]
        : [];

    renderizarMapa("map-detalhes", pontosMapa, { zoom: 16 });
  } catch (err) {
    console.error(err);
    exibirAlerta(`Erro ao carregar detalhes do imóvel: ${err.message}`);
    tbody.replaceChildren(
      criarLinhaTabela("Erro", "Não foi possível carregar os dados do servidor.")
    );
    renderizarMapa("map-detalhes", []);
  }
}