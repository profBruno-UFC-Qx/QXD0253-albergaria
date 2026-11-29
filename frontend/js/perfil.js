import { API, obterToken, protegerPagina, encerrarSessao, atualizarCabecalhoAuth } from "./auth.js";
import { renderizarFavoritosNoPerfil } from "./favoritos.js";
import { renderizarInteracoesNoPerfil } from "./contato-visitas.js";

const ORIGEM = API.replace(/\/api\/?$/, "");

const formatoMoeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
});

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

function plural(n, singular, pluralTexto) {
    return `${n} ${Number(n) === 1 ? singular : pluralTexto}`;
}

function urlFotoImovel(imovel) {
    const foto = (imovel?.midia ?? []).find((m) => m.mime?.startsWith("image"));
    if (!foto) return "./images/image1.jpeg";
    const url = foto.formats?.thumbnail?.url ?? foto.url;
    if (!url) return "./images/image1.jpeg";
    return url.startsWith("http") ? url : `${ORIGEM}${url}`;
}

function criarLinhaAnuncioAnunciante(anuncio) {
    const imovel = anuncio.imovel ?? {};
    const imovelId = imovel.documentId ?? imovel.id ?? anuncio.documentId ?? anuncio.id ?? "";
    const titulo = anuncio.titulo || imovel.nome || "Imóvel";
    const end = imovel.endereco ?? {};
    const localTexto = [end.bairro, end.cidade].filter(Boolean).join(", ");
    const specsTexto = [
        imovel.quartos ? plural(imovel.quartos, "quarto", "quartos") : "",
        imovel.banheiros ? plural(imovel.banheiros, "banheiro", "banheiros") : "",
        imovel.metragem ? `${imovel.metragem} m²` : "",
    ]
        .filter(Boolean)
        .join(" · ");

    const img = criarElemento("img", {
        className: "rounded object-fit-cover thumb-resultado",
        attrs: {
            src: urlFotoImovel(imovel),
            alt: imovel.nome || titulo,
        },
    });

    const tdImovel = criarElemento("td", {}, [
        criarElemento("div", { className: "fw-semibold", text: titulo }),
        ...(localTexto
            ? [criarElemento("div", { className: "small text-muted", text: localTexto })]
            : []),
        ...(specsTexto
            ? [criarElemento("div", { className: "small text-secondary", text: specsTexto })]
            : []),
    ]);

    const preco = anuncio.preco != null ? Number(anuncio.preco) : null;
    const tdValor = criarElemento("td", {
        className: "fw-semibold text-success text-nowrap",
        text: preco != null ? `${formatoMoeda.format(preco)}/mês` : "Sob consulta",
    });

    const btnDetalhes = criarElemento(
        "a",
        {
            className: imovelId
                ? "btn btn-sm btn-success"
                : "btn btn-sm btn-success disabled",
            text: "Ver detalhes",
            attrs: {
                href: imovelId
                    ? `./detalhes.html?id=${encodeURIComponent(imovelId)}`
                    : "./detalhes.html",
                "aria-disabled": imovelId ? null : "true",
            },
        }
    );

    const tdAcoes = criarElemento("td", { className: "text-end" }, [btnDetalhes]);

    return criarElemento("tr", {}, [
        criarElemento("td", {}, [img]),
        tdImovel,
        tdValor,
        tdAcoes,
    ]);
}

async function carregarAnunciosDoAnuncianteNoPerfil(user, token) {
    const tbody = document.getElementById("tbody-perfil-imoveis");
    if (!tbody) return;

    const tdCarregando = criarElemento("td", {
        className: "text-center text-muted py-4",
        text: "Carregando anúncios...",
        attrs: { colspan: "4" },
    });
    tbody.replaceChildren(criarElemento("tr", {}, [tdCarregando]));

    try {
        const headers = { Authorization: `Bearer ${token}` };
        const respMe = await fetch(`${API}/users/me?populate=anunciante`, { headers });
        const me = respMe.ok ? await respMe.json() : user;
        const anuncianteId = me?.anunciante?.documentId;

        if (!anuncianteId) {
            const tdSemAnunciante = criarElemento("td", {
                className: "text-center text-muted py-4",
                text: "Seu usuário ainda não está vinculado a um anunciante.",
                attrs: { colspan: "4" },
            });
            tbody.replaceChildren(criarElemento("tr", {}, [tdSemAnunciante]));
            return;
        }

        const params = new URLSearchParams();
        params.set("filters[imovel][anunciante][documentId][$eq]", anuncianteId);
        params.set("populate[0]", "imovel");
        params.set("populate[1]", "imovel.midia");
        params.set("populate[2]", "imovel.endereco");
        params.set("sort", "createdAt:desc");
        params.set("pagination[pageSize]", "100");

        const respAnuncios = await fetch(`${API}/anuncios?${params}`, { headers });
        if (!respAnuncios.ok) {
            const corpo = await respAnuncios.json().catch(() => null);
            throw new Error(corpo?.error?.message || `Erro ${respAnuncios.status}`);
        }

        const json = await respAnuncios.json();
        const lista = Array.isArray(json.data) ? json.data : [];

        if (lista.length === 0) {
            const tdVazio = criarElemento("td", {
                className: "text-center text-muted py-4",
                text: "Nenhum anúncio cadastrado ainda.",
                attrs: { colspan: "4" },
            });
            tbody.replaceChildren(criarElemento("tr", {}, [tdVazio]));
            return;
        }

        const fragment = document.createDocumentFragment();
        lista.forEach((anuncio) => fragment.appendChild(criarLinhaAnuncioAnunciante(anuncio)));
        tbody.replaceChildren(fragment);
    } catch (err) {
        console.error(err);
        const tdErro = criarElemento("td", {
            className: "text-center text-danger py-4",
            text: `Não foi possível carregar os anúncios: ${err.message}`,
            attrs: { colspan: "4" },
        });
        tbody.replaceChildren(criarElemento("tr", {}, [tdErro]));
    }
}

function exibirDadosUsuario(user) {
    const nome = user.nome || "";
    const sobrenome = user.sobrenome || "";
    const nomeCompleto = `${nome} ${sobrenome}`.trim() || user.username || "Usuário";
    const primeiroNome = nome.trim() || user.username || "usuário";
    const iniciais =
        `${nome.charAt(0)}${sobrenome.charAt(0)}`.toUpperCase() ||
        (user.username || "US").slice(0, 2).toUpperCase();
    const isAnunciante =
        String(user.tipo_perfil ?? "").trim().toUpperCase() === "ANUNCIANTE";

    const saudacaoEl = document.getElementById("perfil-saudacao");
    if (saudacaoEl) {
        saudacaoEl.textContent = `Olá, ${primeiroNome}!`;
    }

    document.getElementById("perfil-iniciais").textContent = iniciais;
    document.getElementById("perfil-nome-completo").textContent = nomeCompleto;
    document.getElementById("perfil-username").textContent = `@${user.username || ""}`;

    const badge = document.getElementById("perfil-badge");
    badge.textContent = isAnunciante ? "Anunciante" : "Interessado";
    badge.className = `badge rounded-pill ${isAnunciante ? "text-bg-success" : "text-bg-secondary"}`;

    document.getElementById("dados-nome").textContent = nome || "-";
    document.getElementById("dados-sobrenome").textContent = sobrenome || "-";
    document.getElementById("dados-username").textContent = user.username || "-";
    document.getElementById("dados-email").textContent = user.email || "-";
    document.getElementById("dados-telefone").textContent = user.telefone || "-";
    document.getElementById("dados-perfil").textContent = isAnunciante
        ? "Anunciante"
        : "Interessado";
}

function preencherModalEdicao(user) {
    document.getElementById("edit-nome").value = user.nome || "";
    document.getElementById("edit-sobrenome").value = user.sobrenome || "";
    document.getElementById("edit-username").value = user.username || "";
    document.getElementById("edit-email").value = user.email || "";
    document.getElementById("edit-telefone").value = user.telefone || "";

    const feedback = document.getElementById("feedback-editar-perfil");
    if (feedback) {
        feedback.replaceChildren();
    }
}

function configurarModalEdicao(usuarioRef, token) {
    const modalEl = document.getElementById("modal-editar-perfil");
    const formEl = document.getElementById("form-editar-perfil");
    const feedbackEl = document.getElementById("feedback-editar-perfil");
    const btnSalvar = document.getElementById("btn-salvar-perfil");

    if (!modalEl || !formEl) return;

    modalEl.addEventListener("show.bs.modal", () => {
        preencherModalEdicao(usuarioRef.atual);
    });

    formEl.addEventListener("submit", async (e) => {
        e.preventDefault();

        const payload = {
            nome: document.getElementById("edit-nome").value.trim(),
            sobrenome: document.getElementById("edit-sobrenome").value.trim(),
            username: document.getElementById("edit-username").value.trim(),
            email: document.getElementById("edit-email").value.trim(),
            telefone: document.getElementById("edit-telefone").value.trim(),
        };

        if (btnSalvar) btnSalvar.disabled = true;
        if (feedbackEl) feedbackEl.replaceChildren();

        try {
            const resp = await fetch(`${API}/users/${encodeURIComponent(usuarioRef.atual.id)}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(payload),
            });

            if (!resp.ok) {
                const corpo = await resp.json().catch(() => null);
                throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
            }

            const atualizado = await resp.json();
            usuarioRef.atual = { ...usuarioRef.atual, ...payload, ...atualizado };
            exibirDadosUsuario(usuarioRef.atual);
            atualizarCabecalhoAuth(usuarioRef.atual);

            if (feedbackEl) {
                feedbackEl.appendChild(
                    criarElemento("div", {
                        className: "alert alert-success py-2 mb-0 small",
                        text: "Dados atualizados com sucesso!",
                    })
                );
            }

            setTimeout(() => {
                window.bootstrap?.Modal.getInstance(modalEl)?.hide();
            }, 600);
        } catch (err) {
            console.error(err);
            if (feedbackEl) {
                feedbackEl.appendChild(
                    criarElemento("div", {
                        className: "alert alert-danger py-2 mb-0 small",
                        text: `Não foi possível salvar: ${err.message}`,
                    })
                );
            }
        } finally {
            if (btnSalvar) btnSalvar.disabled = false;
        }
    });
}

export async function inicializarPerfil() {
    const conteudo = document.getElementById("conteudo-perfil");
    if (!conteudo) return;

    const user = await protegerPagina();
    if (!user) return;

    const token = obterToken();
    const usuarioRef = { atual: user };

    atualizarCabecalhoAuth(usuarioRef.atual);
    conteudo.classList.remove("d-none");

    exibirDadosUsuario(usuarioRef.atual);
    configurarModalEdicao(usuarioRef, token);

    const btnLogout = document.getElementById("btn-logout-perfil");
    if (btnLogout) {
        btnLogout.addEventListener("click", () => encerrarSessao("./index.html"));
    }

    const isAnunciante = String(usuarioRef.atual.tipo_perfil ?? "").trim().toUpperCase() === "ANUNCIANTE";
    const secaoAnuncios = document.getElementById("secao-anuncios-anunciante");
    const secaoFavoritos = document.getElementById("secao-favoritos");
    const secaoInteracoes = document.getElementById("secao-interacoes");
    const listaFavoritos = document.getElementById("perfil-favoritos");
    const listaInteracoes = document.getElementById("perfil-interacoes");

    if (isAnunciante) {
        secaoAnuncios?.classList.remove("d-none");
        secaoFavoritos?.classList.add("d-none");
        secaoInteracoes?.classList.add("d-none");
        await carregarAnunciosDoAnuncianteNoPerfil(usuarioRef.atual, token);
        return;
    }

    secaoAnuncios?.classList.add("d-none");
    secaoFavoritos?.classList.remove("d-none");
    secaoInteracoes?.classList.remove("d-none");

    await Promise.all([
        renderizarFavoritosNoPerfil(listaFavoritos),
        renderizarInteracoesNoPerfil(listaInteracoes),
    ]);
}