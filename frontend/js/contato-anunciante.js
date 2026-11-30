import { API, obterToken } from "./auth.js";

const STATUS_BADGE = {
    NOVO: { texto: "Novo", classe: "text-bg-warning" },
    LIDO: { texto: "Lido", classe: "text-bg-secondary" },
    RESPONDIDO: { texto: "Respondido", classe: "text-bg-success" },
    PENDENTE: { texto: "Pendente", classe: "text-bg-warning" },
    CONFIRMADA: { texto: "Confirmada", classe: "text-bg-success" },
    RECUSADA: { texto: "Recusada", classe: "text-bg-danger" },
    CANCELADA: { texto: "Cancelada", classe: "text-bg-dark" },
};

let registros = [];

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

function limparTelefoneWhatsApp(telefone) {
    const digitos = String(telefone ?? "").replace(/\D/g, "");
    if (!digitos) return "";
    return digitos.startsWith("55") ? digitos : `55${digitos}`;
}

function formatarDataVisita(dataVisita, horario) {
    let dataFormatada = "";
    if (dataVisita) {
        const partes = String(dataVisita).split("T")[0].split("-");
        if (partes.length === 3) {
            dataFormatada = `${partes[2]}/${partes[1]}/${partes[0]}`;
        } else {
            dataFormatada = String(dataVisita);
        }
    }
    const horaFormatada = horario ? String(horario).trim() : "";
    return [dataFormatada, horaFormatada].filter(Boolean).join(" ") || "—";
}

async function buscarMapaImoveisAnunciante(anuncianteId, token) {
    const mapa = new Map();

    for (const status of ["published", "draft"]) {
        const params = new URLSearchParams();
        params.set("filters[anunciante][documentId][$eq]", anuncianteId);
        params.set("populate[0]", "endereco");
        params.set("status", status);
        params.set("pagination[pageSize]", "100");

        const resp = await buscarJson(`${API}/imovels?${params}`, token).catch(() => ({ data: [] }));
        for (const imovel of resp.data ?? []) {
            if (imovel.documentId) mapa.set(String(imovel.documentId), imovel);
            if (imovel.id != null) mapa.set(String(imovel.id), imovel);
        }
    }

    return mapa;
}

function resolverImovelRegistro(item, mapaImoveis) {
    const imovelRel = item.imovel;
    const refId =
        typeof imovelRel === "string" || typeof imovelRel === "number"
            ? String(imovelRel)
            : String(imovelRel?.documentId ?? imovelRel?.id ?? "");

    const imovelReferenciado = refId ? mapaImoveis.get(refId) : null;
    const objImovel = typeof imovelRel === "object" && imovelRel !== null ? imovelRel : {};

    const nome =
        objImovel.nome ||
        objImovel.titulo ||
        imovelReferenciado?.nome ||
        imovelReferenciado?.titulo ||
        "—";

    const bairro =
        objImovel.endereco?.bairro ||
        imovelReferenciado?.endereco?.bairro ||
        "";

    return { nome, bairro };
}

function normalizarContato(item, mapaImoveis) {
    const usuario = item.usuario ?? {};
    const nome =
        [usuario.nome, usuario.sobrenome].filter(Boolean).join(" ").trim() ||
        usuario.username ||
        "Visitante";
    const email = usuario.email ?? "";
    const telefone = item.telefone_contato || usuario.telefone || "";
    const { nome: imovelNome, bairro } = resolverImovelRegistro(item, mapaImoveis);
    const mensagem = item.mensagem ?? "";
    const status = String(item.status_contato ?? "NOVO").toUpperCase();

    return {
        chave: `contato:${item.documentId ?? item.id}`,
        tipo: "contato",
        documentId: item.documentId,
        nome,
        email,
        telefone,
        imovelNome,
        bairro,
        mensagem,
        visitaTexto: "—",
        status,
        canal: item.canal ?? "MENSAGEM",
        createdAt: item.createdAt ?? "",
    };
}

function normalizarVisita(item, mapaImoveis) {
    const usuario = item.usuario ?? {};
    const nome =
        [usuario.nome, usuario.sobrenome].filter(Boolean).join(" ").trim() ||
        usuario.username ||
        "Visitante";
    const email = usuario.email ?? "";
    const telefone = item.telefone_contato || usuario.telefone || "";
    const { nome: imovelNome, bairro } = resolverImovelRegistro(item, mapaImoveis);
    const mensagem = item.observacoes ?? "";
    const status = String(item.status_visita ?? "PENDENTE").toUpperCase();

    return {
        chave: `visita:${item.documentId ?? item.id}`,
        tipo: "visita",
        documentId: item.documentId,
        nome,
        email,
        telefone,
        imovelNome,
        bairro,
        mensagem,
        visitaTexto: formatarDataVisita(item.data_visita, item.horario),
        status,
        canal: "VISITA",
        createdAt: item.createdAt ?? "",
    };
}

function atualizarResumoPendentes() {
    const badge = document.getElementById("resumoPendentes");
    if (!badge) return;
    const qtd = registros.filter((r) => r.status === "PENDENTE" || r.status === "NOVO").length;
    badge.textContent = `${qtd} pendente${qtd === 1 ? "" : "s"}`;
}

function preencherFiltroStatus() {
    const select = document.getElementById("filtroStatus");
    if (!select) return;

    const atual = select.value || "todos";
    const statusPresentes = [...new Set(registros.map((r) => r.status))];
    const ordemPadrao = [
        "PENDENTE",
        "NOVO",
        "CONFIRMADA",
        "LIDO",
        "RESPONDIDO",
        "RECUSADA",
        "CANCELADA",
    ];
    const chavesOrdenadas = [
        ...ordemPadrao.filter((s) => statusPresentes.includes(s)),
        ...statusPresentes.filter((s) => !ordemPadrao.includes(s)),
    ];

    const opcoes = [
        criarElemento("option", { text: `Todos (${registros.length})`, attrs: { value: "todos" } }),
        criarElemento("option", {
            text: "Apenas pendentes / novos",
            attrs: { value: "__pendentes__" },
        }),
        ...chavesOrdenadas.map((st) => {
            const info = STATUS_BADGE[st] ?? { texto: st };
            const total = registros.filter((r) => r.status === st).length;
            return criarElemento("option", {
                text: `${info.texto} (${total})`,
                attrs: { value: st },
            });
        }),
    ];

    select.replaceChildren(...opcoes);
    select.value = [...select.options].some((o) => o.value === atual) ? atual : "todos";
}

function mensagemTabela(tbody, texto) {
    const td = criarElemento("td", {
        className: "text-center text-muted py-4",
        text: texto,
        attrs: { colspan: "6" },
    });
    tbody.replaceChildren(criarElemento("tr", {}, [td]));
}

function criarItemAcao(acao, chave, iconeClasse, texto, extraClasse = "") {
    const icone = criarElemento("i", { className: `${iconeClasse} fa-fw me-2`, attrs: { "aria-hidden": "true" } });
    const botao = criarElemento(
        "button",
        {
            className: `dropdown-item ${extraClasse}`.trim(),
            attrs: { type: "button", "data-acao": acao, "data-chave": chave },
        },
        [icone, texto]
    );
    return criarElemento("li", {}, [botao]);
}

function criarMenuAcoes(reg) {
    const btnToggle = criarElemento("button", {
        className: "btn btn-sm btn-outline-secondary dropdown-toggle",
        attrs: {
            type: "button",
            "data-bs-toggle": "dropdown",
            "data-bs-popper-config": '{"strategy":"fixed"}',
            "aria-expanded": "false",
            "aria-label": "Ações",
        },
    });

    const itens = [
        criarItemAcao("ver-mensagem", reg.chave, "far fa-envelope", "Ver mensagem"),
    ];

    const waNumero = limparTelefoneWhatsApp(reg.telefone);
    if (waNumero) {
        const iconeWa = criarElemento("i", {
            className: "fab fa-whatsapp fa-fw me-2",
            attrs: { "aria-hidden": "true" },
        });
        const linkWa = criarElemento(
            "a",
            {
                className: "dropdown-item",
                text: "Responder no WhatsApp",
                attrs: {
                    href: `https://wa.me/${waNumero}`,
                    target: "_blank",
                    rel: "noopener",
                },
            }
        );
        linkWa.prepend(iconeWa);
        itens.push(criarElemento("li", {}, [linkWa]));
    }

    if (reg.tipo === "visita") {
        if (reg.status === "PENDENTE") {
            itens.push(criarElemento("li", {}, [criarElemento("hr", { className: "dropdown-divider" })]));
            itens.push(
                criarItemAcao("confirmar-visita", reg.chave, "far fa-circle-check", "Confirmar visita")
            );
            itens.push(
                criarItemAcao(
                    "recusar-visita",
                    reg.chave,
                    "far fa-circle-xmark",
                    "Recusar visita",
                    "text-danger"
                )
            );
        } else if (reg.status === "CONFIRMADA") {
            itens.push(criarElemento("li", {}, [criarElemento("hr", { className: "dropdown-divider" })]));
            itens.push(
                criarItemAcao(
                    "cancelar-visita",
                    reg.chave,
                    "far fa-circle-xmark",
                    "Cancelar visita",
                    "text-danger"
                )
            );
        }
    } else if (reg.tipo === "contato") {
        itens.push(criarElemento("li", {}, [criarElemento("hr", { className: "dropdown-divider" })]));
        if (reg.status !== "LIDO") {
            itens.push(criarItemAcao("marcar-lido", reg.chave, "far fa-envelope-open", "Marcar como lido"));
        }
        if (reg.status !== "RESPONDIDO") {
            itens.push(
                criarItemAcao("marcar-respondido", reg.chave, "far fa-circle-check", "Marcar como respondido")
            );
        }
    }

    const menu = criarElemento("ul", { className: "dropdown-menu dropdown-menu-end" }, itens);
    return criarElemento("div", { className: "dropdown" }, [btnToggle, menu]);
}

function criarLinha(reg) {
    const infoStatus = STATUS_BADGE[reg.status] ?? {
        texto: reg.status,
        classe: "text-bg-secondary",
    };

    const tdContato = criarElemento("td", {}, [
        criarElemento("div", { className: "fw-semibold", text: reg.nome }),
        ...(reg.email ? [criarElemento("div", { className: "small text-muted", text: reg.email })] : []),
    ]);

    const tdImovel = criarElemento("td", { className: "small", text: reg.imovelNome });

    const tdMensagem = criarElemento("td", { className: "small text-muted" }, [
        criarElemento("div", {
            className: "mensagem-tabela",
            text: reg.mensagem || "—",
            attrs: { title: reg.mensagem || "" },
        }),
    ]);

    const tdVisita = criarElemento("td", { className: "small text-nowrap", text: reg.visitaTexto });

    const tdStatus = criarElemento("td", {}, [
        criarElemento("span", { className: `badge ${infoStatus.classe}`, text: infoStatus.texto }),
    ]);

    const tdAcoes = criarElemento("td", { className: "text-end" }, [criarMenuAcoes(reg)]);

    return criarElemento("tr", {}, [tdContato, tdImovel, tdMensagem, tdVisita, tdStatus, tdAcoes]);
}

function aplicarFiltros(tbody) {
    const busca = (document.getElementById("filtroBusca")?.value ?? "").trim().toLowerCase();
    const status = document.getElementById("filtroStatus")?.value ?? "todos";

    const filtrados = registros.filter((r) => {
        const textoBusca = `${r.nome} ${r.email} ${r.imovelNome} ${r.bairro} ${r.mensagem}`.toLowerCase();
        const okBusca = !busca || textoBusca.includes(busca);

        let okStatus = true;
        if (status === "__pendentes__") {
            okStatus = r.status === "PENDENTE" || r.status === "NOVO";
        } else if (status !== "todos") {
            okStatus = r.status === status;
        }

        return okBusca && okStatus;
    });

    if (filtrados.length === 0) {
        mensagemTabela(tbody, "Nenhum contato ou visita encontrado.");
        return;
    }

    const fragment = document.createDocumentFragment();
    filtrados.forEach((reg) => fragment.appendChild(criarLinha(reg)));
    tbody.replaceChildren(fragment);
}

function abrirModalMensagem(reg) {
    const modalEl = document.getElementById("modalContato");
    if (!modalEl) {
        alert(reg.mensagem || "Sem mensagem.");
        return;
    }

    const tituloEl = document.getElementById("modalContatoTitulo");
    const metaEl = document.getElementById("modalContatoMeta");
    const msgEl = document.getElementById("modalContatoMensagem");
    const waEl = document.getElementById("modalContatoWhatsApp");

    if (tituloEl) {
        tituloEl.textContent =
            reg.tipo === "visita" ? `Visita — ${reg.nome}` : `Mensagem de ${reg.nome}`;
    }

    if (metaEl) {
        const detalhes = [
            `Imóvel: ${reg.imovelNome}`,
            reg.email ? `E-mail: ${reg.email}` : "",
            reg.telefone ? `Telefone: ${reg.telefone}` : "",
            reg.tipo === "visita" ? `Data/Horário: ${reg.visitaTexto}` : `Canal: ${reg.canal}`,
        ].filter(Boolean);
        metaEl.textContent = detalhes.join("  •  ");
    }

    if (msgEl) {
        msgEl.textContent = reg.mensagem || "Nenhuma mensagem ou observação informada.";
    }

    if (waEl) {
        const waNumero = limparTelefoneWhatsApp(reg.telefone);
        if (waNumero) {
            waEl.href = `https://wa.me/${waNumero}`;
            waEl.classList.remove("d-none");
        } else {
            waEl.classList.add("d-none");
        }
    }

    if (reg.tipo === "contato" && reg.status === "NOVO" && reg.documentId) {
        const token = obterToken();
        if (token) {
            fetch(`${API}/contatos/${encodeURIComponent(reg.documentId)}`, {
                method: "PUT",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ data: { status_contato: "LIDO" } }),
            })
                .then((r) => (r.ok ? r.json() : null))
                .then(() => {
                    reg.status = "LIDO";
                    atualizarResumoPendentes();
                    preencherFiltroStatus();
                    const tbody = document.getElementById("tabelaContatos");
                    if (tbody) aplicarFiltros(tbody);
                })
                .catch(() => { });
        }
    }

    const instancia = bootstrap.Modal.getOrCreateInstance(modalEl);
    instancia.show();
}

async function alterarStatusRegistro(tbody, btn, reg, novoStatus) {
    const token = obterToken();
    if (!token || !reg?.documentId) return;

    const endpoint =
        reg.tipo === "visita"
            ? `${API}/visitas/${encodeURIComponent(reg.documentId)}`
            : `${API}/contatos/${encodeURIComponent(reg.documentId)}`;

    const campoStatus = reg.tipo === "visita" ? "status_visita" : "status_contato";

    btn.disabled = true;
    try {
        const resp = await fetch(endpoint, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ data: { [campoStatus]: novoStatus } }),
        });

        if (!resp.ok) {
            const corpo = await resp.json().catch(() => null);
            throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
        }

        reg.status = novoStatus;
        atualizarResumoPendentes();
        preencherFiltroStatus();
        aplicarFiltros(tbody);
    } catch (err) {
        console.error(err);
        alert(`Não foi possível atualizar o status: ${err.message}`);
        btn.disabled = false;
    }
}

export async function inicializarContatos() {
    const tbody = document.getElementById("tabelaContatos");
    if (!tbody) return;

    if (!tbody.dataset.eventosRegistrados) {
        tbody.dataset.eventosRegistrados = "true";

        document.getElementById("formFiltros")?.addEventListener("submit", (e) => {
            e.preventDefault();
            aplicarFiltros(tbody);
        });
        document.getElementById("filtroBusca")?.addEventListener("input", () => aplicarFiltros(tbody));
        document.getElementById("filtroStatus")?.addEventListener("change", () => aplicarFiltros(tbody));

        tbody.addEventListener("click", async (e) => {
            const btn = e.target.closest("button[data-acao]");
            if (!btn || !btn.dataset.chave) return;

            const reg = registros.find((r) => r.chave === btn.dataset.chave);
            if (!reg) return;

            const acao = btn.dataset.acao;
            if (acao === "ver-mensagem") {
                abrirModalMensagem(reg);
            } else if (acao === "confirmar-visita") {
                await alterarStatusRegistro(tbody, btn, reg, "CONFIRMADA");
            } else if (acao === "recusar-visita") {
                await alterarStatusRegistro(tbody, btn, reg, "RECUSADA");
            } else if (acao === "cancelar-visita") {
                await alterarStatusRegistro(tbody, btn, reg, "CANCELADA");
            } else if (acao === "marcar-lido") {
                await alterarStatusRegistro(tbody, btn, reg, "LIDO");
            } else if (acao === "marcar-respondido") {
                await alterarStatusRegistro(tbody, btn, reg, "RESPONDIDO");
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
            registros = [];
            atualizarResumoPendentes();
            preencherFiltroStatus();
            mensagemTabela(tbody, "Seu usuário ainda não está vinculado a um anunciante.");
            return;
        }

        const paramsContatos = new URLSearchParams();
        paramsContatos.set("filters[anunciante][documentId][$eq]", anuncianteId);
        paramsContatos.set("populate[0]", "usuario");
        paramsContatos.set("populate[1]", "imovel");
        paramsContatos.set("populate[2]", "imovel.endereco");
        paramsContatos.set("sort", "createdAt:desc");
        paramsContatos.set("status", "draft");
        paramsContatos.set("pagination[pageSize]", "100");

        const paramsVisitas = new URLSearchParams();
        paramsVisitas.set("filters[anunciante][documentId][$eq]", anuncianteId);
        paramsVisitas.set("populate[0]", "usuario");
        paramsVisitas.set("populate[1]", "imovel");
        paramsVisitas.set("populate[2]", "imovel.endereco");
        paramsVisitas.set("sort", "createdAt:desc");
        paramsVisitas.set("status", "draft");
        paramsVisitas.set("pagination[pageSize]", "100");

        const [respContatos, respVisitas, mapaImoveis] = await Promise.all([
            buscarJson(`${API}/contatos?${paramsContatos}`, token).catch(() => ({ data: [] })),
            buscarJson(`${API}/visitas?${paramsVisitas}`, token).catch(() => ({ data: [] })),
            buscarMapaImoveisAnunciante(anuncianteId, token),
        ]);

        const listaContatos = (respContatos.data ?? []).map((item) =>
            normalizarContato(item, mapaImoveis)
        );
        const listaVisitas = (respVisitas.data ?? []).map((item) =>
            normalizarVisita(item, mapaImoveis)
        );

        registros = [...listaContatos, ...listaVisitas].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        atualizarResumoPendentes();
        preencherFiltroStatus();
        aplicarFiltros(tbody);
    } catch (err) {
        console.error(err);
        mensagemTabela(tbody, `Não foi possível carregar os contatos: ${err.message}`);
    }
}