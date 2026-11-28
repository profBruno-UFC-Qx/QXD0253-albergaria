const CENTRO_QUIXADA = [-4.9714, -39.0153];
const instanciasMapa = new WeakMap();

function criarConteudoPopup(ponto) {
  const wrap = document.createElement("div");
  wrap.className = "popup-mapa-wrap";

  const strong = document.createElement("strong");
  strong.textContent = ponto.titulo ?? "Imóvel";
  wrap.appendChild(strong);

  if (ponto.preco) {
    wrap.appendChild(document.createElement("br"));
    const precoSpan = document.createElement("span");
    precoSpan.className = "popup-mapa-preco";
    precoSpan.textContent = ponto.preco;
    wrap.appendChild(precoSpan);
  }

  if (ponto.bairro) {
    wrap.appendChild(document.createElement("br"));
    const bairroSmall = document.createElement("small");
    bairroSmall.className = "popup-mapa-bairro";
    bairroSmall.textContent = ponto.bairro;
    wrap.appendChild(bairroSmall);
  }

  return wrap;
}

function atualizarMarcadorUsuario(lat, lng, estado) {
  estado.camadaUsuario.clearLayers();
  const marcador = L.circleMarker([lat, lng], {
    radius: 8,
    color: "#0d6efd",
    weight: 2,
    fillColor: "#3d8bfd",
    fillOpacity: 0.85,
  });
  marcador.bindPopup("Sua localização atual");
  estado.camadaUsuario.addLayer(marcador);
}

function iniciarLocalizacaoTempoReal(estado, zoomPadrao, temOutrosPontos) {
  if (estado.watchId != null || !("geolocation" in navigator)) return;

  estado.watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      atualizarMarcadorUsuario(lat, lng, estado);

      if (!estado.centralizouUsuario && !temOutrosPontos) {
        estado.centralizouUsuario = true;
        estado.mapa.setView([lat, lng], zoomPadrao);
      }
    },
    () => {
      if (!estado.centralizouUsuario && !temOutrosPontos) {
        estado.mapa.setView(CENTRO_QUIXADA, zoomPadrao);
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 5000,
    }
  );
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
    const camadaUsuario = L.layerGroup().addTo(mapa);
    estado = {
      mapa,
      camadaMarcadores,
      camadaUsuario,
      marcadoresPorChave: new Map(),
      centralizouUsuario: false,
      watchId: null,
    };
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

  const usarLocalizacaoAtual =
    opcoes.localizacaoAtual ?? (bounds.length === 0 && !opcoes.centro);

  if (bounds.length > 0 && opcoes.ajustarZoom !== false) {
    if (bounds.length === 1) {
      estado.mapa.setView(bounds[0], opcoes.zoom ?? 15);
    } else {
      estado.mapa.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    }
  } else if (opcoes.centro) {
    estado.mapa.setView(opcoes.centro, opcoes.zoom ?? 14);
  }

  if (usarLocalizacaoAtual) {
    iniciarLocalizacaoTempoReal(estado, opcoes.zoom ?? 15, bounds.length > 0);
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