import { API, obterToken } from "./auth.js";

export const STATUS_POR_ACAO = {
    indisponivel: "INDISPONIVEL",
    alugado: "ALUGADO",
};

export function irParaDetalhes(imovelId) {
    window.location.href = `./detalhes.html?id=${encodeURIComponent(imovelId)}`;
}

export async function atualizarStatusImovel(imovelId, status) {
    const token = obterToken();
    if (!token) throw new Error("Sua sessão expirou. Faça login novamente.");

    const resp = await fetch(`${API}/imovels/${encodeURIComponent(imovelId)}`, {
        method: "PUT",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ data: { status_imovel: status } }),
    });

    if (!resp.ok) {
        const corpo = await resp.json().catch(() => null);
        throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
    }
}

export async function excluirImovel(imovelId) {
    const token = obterToken();
    if (!token) throw new Error("Sua sessão expirou. Faça login novamente.");

    const resp = await fetch(`${API}/imovels/${encodeURIComponent(imovelId)}`, {
        method: "DELETE",
        headers: {
            Authorization: `Bearer ${token}`,
        },
    });

    if (!resp.ok) {
        const corpo = await resp.json().catch(() => null);
        throw new Error(corpo?.error?.message || `Erro ${resp.status}`);
    }
}