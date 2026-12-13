// presentacion.js — Presentación de los equipos antes del pitazo inicial, como en la tele:
// escudo, nombre, fortalezas y alineación de cada lado, con un «VS» al centro mientras la cámara
// recorre el estadio. Dura unos 5 s y se salta con Espacio, Enter o un clic.

import { FORMACION } from '../config.js';
import { escudo } from '../mundo/escudo.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const claro = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 70; };

function lado(d, clase, rotulo) {
  const tinta = claro(d.camiseta) ? d.camiseta : d.detalle;       // un color del equipo que se lea sobre fondo oscuro
  const barra = (nombre, v) => `<li><span>${nombre}</span><i><b style="--v:${Math.round((v - 55) / 40 * 100)}%"></b></i><em>${v}</em></li>`;
  return `<div class="pr-lado ${clase}" style="--c:${d.camiseta};--t:${tinta}">
    <div class="pr-escudo">${escudo(d, 132)}</div>
    <div class="pr-datos">
      <small>${rotulo}</small><h2>${esc(d.nombre)}</h2>
      <ul>${barra('Ataque', d.ata)}${barra('Defensa', d.def)}${barra('Velocidad', d.vel)}${barra('Arquero', d.arq)}</ul>
      <ol>${FORMACION.map((f) => `<li><b>${f.numero}</b>${f.rol}</li>`).join('')}</ol>
    </div></div>`;
}

let actual = null;
export function presentar({ local, visita, etapa, sede }, alTerminar) {
  actual?.cerrar(true);
  const el = document.createElement('div');
  el.id = 'presenta';
  el.innerHTML = `<div class="pr-cab"><small>Copa Arena 2026</small><b>${esc(etapa || 'Amistoso')}</b>${sede ? `<em>${esc(sede.nombre)} · ${esc(sede.ciudad)}</em>` : ''}</div>
    ${lado(local, 'izq', 'Local')}<div class="pr-vs"><span>VS</span></div>${lado(visita, 'der', 'Visita')}
    <div class="pr-pie"><kbd>Espacio</kbd> saltar</div>`;
  document.body.append(el);
  document.body.classList.add('presentando');
  requestAnimationFrame(() => el.classList.add('entra'));
  let hecho = false;
  const tecla = (e) => { if (['Space', 'Enter', 'KeyK', 'Escape'].includes(e.code)) cerrar(); };
  function cerrar(sinAviso = false) {
    if (hecho) return; hecho = true;
    clearTimeout(reloj); removeEventListener('keydown', tecla);
    el.classList.add('sale'); document.body.classList.remove('presentando');
    setTimeout(() => el.remove(), 550);
    if (actual === ctl) actual = null;
    if (!sinAviso) alTerminar?.();
  }
  const reloj = setTimeout(cerrar, 5200);
  addEventListener('keydown', tecla);
  el.addEventListener('click', () => cerrar());
  const ctl = { cerrar };
  actual = ctl;
  return ctl;
}
export const cerrarPresentacion = () => actual?.cerrar(true);
