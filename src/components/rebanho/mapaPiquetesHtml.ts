import { colors } from '../../styles/colors';
import type { PiqueteMapa } from '../../services/ondeEstaService';

/** JSON seguro dentro de <script>: um nome com "</script>" não fecha a página. */
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/**
 * Página do mapa: satélite (o mesmo da aba Piquetes) com os piquetes do lote.
 * Avisa PRONTO quando a imagem carregou, espera `comecar()` e avisa CHEGOU no fim do voo.
 * Imagem que falha na internet é pedida ao app (TILE_REQUEST), que tem o mapa baixado.
 */
export const mapaPiquetesHtml = (piquetes: PiqueteMapa[], idAtual: string | null, tag: string): string => `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<script>function avisar(m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); }</script>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" onerror="avisar({ type: 'ERRO' })"></script>
<style>
html, body, #map { height: 100%; margin: 0; background: ${colors.border.default}; }
path.piquete { opacity: 0; transition: opacity .45s ease, fill-opacity .6s ease, stroke-opacity .6s ease; }
path.piquete.visivel { opacity: 1; }
.nome { color: #fff; font: 700 12px sans-serif; text-align: center; text-shadow: 0 1px 3px #000, 0 0 2px #000; white-space: nowrap;
  opacity: 0; transition: opacity .4s ease; }
.perto .nome { opacity: 1; }
.pino { position: relative; }
.pino b { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); background: #fff; color: ${colors.text.accent};
  border: 3px solid ${colors.situacao.feita}; border-radius: 10px; padding: 5px 10px; font: 800 16px sans-serif; white-space: nowrap;
  animation: cair .45s cubic-bezier(.3,1.5,.6,1) both; }
.pino i { position: absolute; left: -28px; top: -28px; width: 56px; height: 56px; border-radius: 50%; background: ${colors.brand.primary};
  animation: pulsar 2.2s ease-out infinite; }
@keyframes cair { from { opacity: 0; transform: translate(-50%, -160%); } to { opacity: 1; transform: translate(-50%, -50%); } }
@keyframes pulsar { from { opacity: .7; transform: scale(.6); } to { opacity: 0; transform: scale(2.4); } }
</style></head>
<body><div id="map"></div>
<script>
if (window.L) {
  var piquetes = ${json(piquetes)}, idAtual = ${json(idAtual)}, tag = ${json(tag)};
  var map = L.map('map', { zoomControl: false, dragging: false, touchZoom: false, doubleClickZoom: false, zoomSnap: 0 });
  map.attributionControl.setPrefix(false);

  var pedidos = {};
  window.receiveTile = function (id, uri) { var img = pedidos[id]; delete pedidos[id]; if (img && uri) img.src = uri; };
  var satelite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxNativeZoom: 18, maxZoom: 19, attribution: 'Esri' });
  satelite.on('tileerror', function (e) {
    var c = e.coords, id = c.z + '_' + c.x + '_' + c.y;
    if (e.tile.pedido) return;
    e.tile.pedido = true; pedidos[id] = e.tile;
    avisar({ type: 'TILE_REQUEST', reqId: id, z: c.z, x: c.x, y: c.y });
  });
  var pronto = false;
  function ficouPronto() { if (!pronto) { pronto = true; avisar({ type: 'PRONTO' }); } }
  satelite.once('load', ficouPronto);
  setTimeout(ficouPronto, 6000);

  var tudo = L.latLngBounds([]), atual = null, formas = [];
  piquetes.forEach(function (p) { p.coords.forEach(function (c) { tudo.extend(c); }); });
  map.fitBounds(tudo, { padding: [22, 22], animate: false });
  satelite.addTo(map);
  piquetes.forEach(function (p) {
    var f = L.polygon(p.coords, { className: 'piquete', color: '#fff', weight: 1.5, fillColor: '#fff', fillOpacity: .22 }).addTo(map);
    formas.push(f);
    if (p.id === idAtual) { atual = f; return; }
    var el = document.createElement('div'); el.className = 'nome'; el.textContent = p.nome;
    L.marker(f.getBounds().getCenter(), { interactive: false, icon: L.divIcon({ className: '', html: el, iconSize: [90, 16] }) }).addTo(map);
  });

  function perto(sim) { document.getElementById('map').classList.toggle('perto', sim); }
  var voo = 0;
  window.irAoPiquete = function () {
    if (!atual) { avisar({ type: 'CHEGOU' }); return; }
    var meu = ++voo;
    formas.forEach(function (f) { if (f !== atual) f.setStyle({ fillOpacity: .06, opacity: .6 }); });
    atual.setStyle({ color: '${colors.brand.primary}', fillColor: '${colors.brand.primary}', fillOpacity: .4, weight: 4 }).bringToFront();
    map.flyToBounds(atual.getBounds(), { padding: [106, 106], maxZoom: 18, duration: 1.7, easeLinearity: .2 });
    map.once('moveend', function () {
      if (meu !== voo) return;
      perto(true);
      if (!window.pino) {
        var el = document.createElement('div'); el.className = 'pino';
        el.appendChild(document.createElement('i'));
        el.appendChild(document.createElement('b')).textContent = tag;
        window.pino = L.marker(atual.getBounds().getCenter(), { interactive: false, icon: L.divIcon({ className: '', html: el, iconSize: [0, 0] }) }).addTo(map);
      }
      avisar({ type: 'CHEGOU' });
    });
  };
  window.verTodos = function () { voo++; perto(false); map.flyToBounds(tudo, { padding: [22, 22], duration: 1 }); };
  window.comecar = function () {
    var passo = Math.min(30, 550 / formas.length);
    formas.forEach(function (f, i) { setTimeout(function () { f.getElement().classList.add('visivel'); }, i * passo); });
    setTimeout(window.irAoPiquete, formas.length * passo + 750);
  };
}
</script></body></html>`;
