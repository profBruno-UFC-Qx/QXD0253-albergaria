const CENTRO_QUIXADA = [-4.9714, -39.0153];
const instanciasMapa = new WeakMap();

function criarConteudoPopup(ponto) {
  const wrap = document.createElement("div");
  wrap.style.fontFamily = "sans-serif";

  const strong = document.createElement("strong");
  strong.textContent = ponto.titulo ?? "Imóvel";
  wrap.appendChild(strong);

  if (ponto.preco) {
    wrap.appendChild(document.createElement("br"));
    const precoSpan = document.createElement("span");
    precoSpan.style.color = "#1b4d3e";
    precoSpan.style.fontWeight = "bold";
    precoSpan.textContent = ponto.preco;
    wrap.appendChild(precoSpan);
  }

  if (ponto.bairro) {
    wrap.appendChild(document.createElement("br"));
    const bairroSmall = document.createElement("small");
    bairroSmall.style.color = "#555";
    bairroSmall.textContent = ponto.bairro;
    wrap.appendChild(bairroSmall);
  }

  return wrap;
}

export function renderizarMapa(containerId, pontos = [], opcoes = {}) {
  const container =
    typeof containerId === "string"
      ? document.getElementById(containerId)
      : containerId;

  if (!container || typeof L === "undefined") return null;

  let estado = instanciasMapa.get(container);

  if (!estado) {
    const mapa = L.map(container).setView(
      opcoes.centro ?? CENTRO_QUIXADA,
      opcoes.zoom ?? 14
    );
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(mapa);

    const camadaMarcadores = L.layerGroup().addTo(mapa);
    estado = { mapa, camadaMarcadores, marcadoresPorChave: new Map() };
    instanciasMapa.set(container, estado);
  }

  estado.camadaMarcadores.clearLayers();
  estado.marcadoresPorChave.clear();

  const bounds = [];
  for (const ponto of pontos) {
    const lat = Number(ponto.lat);
    const lng = Number(ponto.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

    bounds.push([lat, lng]);
    const marker = L.marker([lat, lng]);
    marker.bindPopup(criarConteudoPopup(ponto));
    estado.camadaMarcadores.addLayer(marker);

    if (ponto.chave != null && ponto.chave !== "") {
      estado.marcadoresPorChave.set(String(ponto.chave), marker);
    }
  }

  if (bounds.length > 0 && opcoes.ajustarZoom !== false) {
    if (bounds.length === 1) {
      estado.mapa.setView(bounds[0], opcoes.zoom ?? 15);
    } else {
      estado.mapa.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    }
  } else if (opcoes.centro) {
    estado.mapa.setView(opcoes.centro, opcoes.zoom ?? 14);
  }

  requestAnimationFrame(() => estado.mapa.invalidateSize());
  return estado.mapa;
}

export function focarOuCriarPontoMapa(containerId, ponto, zoom = 16) {
  const container =
    typeof containerId === "string"
      ? document.getElementById(containerId)
      : containerId;

  if (!container || typeof L === "undefined" || !ponto) return false;
  const estado = instanciasMapa.get(container);
  if (!estado) return false;

  const chave = ponto.chave != null ? String(ponto.chave) : "";
  let marker = chave ? estado.marcadoresPorChave.get(chave) : null;

  const lat = Number(ponto.lat);
  const lng = Number(ponto.lng);

  if (!marker) {
    if (Number.isNaN(lat) || Number.isNaN(lng)) return false;
    marker = L.marker([lat, lng]);
    marker.bindPopup(criarConteudoPopup(ponto));
    estado.camadaMarcadores.addLayer(marker);
    if (chave) {
      estado.marcadoresPorChave.set(chave, marker);
    }
  } else if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
    marker.setLatLng([lat, lng]);
  }

  estado.mapa.invalidateSize();
  estado.mapa.setView(marker.getLatLng(), Math.max(estado.mapa.getZoom(), zoom), {
    animate: true,
  });
  marker.openPopup();
  return true;
}