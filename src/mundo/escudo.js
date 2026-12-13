// escudo.js — Escudo de cada equipo dibujado en SVG a partir de sus colores y del diseño de su
// camiseta (rayas, banda, mitades o mangas). Se usa en el marcador, el menú y la presentación.

const FORMA = 'M32 3 58 10v22c0 15-10 26-26 31C16 58 6 47 6 32V10z';
let cuenta = 0;

export function escudo(d, alto = 28) {
  const id = `esc${++cuenta}`, a = d.camiseta, b = d.detalle;
  const dibujo = {
    rayas: `<path d="M14 0h8v68h-8zM28 0h8v68h-8zM42 0h8v68h-8z" fill="${b}"/>`,
    banda: `<path d="M0 24h64v14H0z" fill="${b}"/>`,
    mitades: `<path d="M32 0h32v68H32z" fill="${b}"/>`,
    mangas: `<path d="M0 0h64v16H0z" fill="${b}"/><path d="M6 44 32 30l26 14v8L32 38 6 52z" fill="${b}"/>`,
  }[d.diseno] || `<path d="M6 40 58 20v10L6 50z" fill="${b}"/>`;
  return `<svg class="escudo" height="${alto}" viewBox="0 0 64 68" role="img" aria-label="${d.nombre}"><defs><clipPath id="${id}"><path d="${FORMA}"/></clipPath></defs>`
    + `<path d="${FORMA}" fill="${a}"/><g clip-path="url(#${id})">${dibujo}<path d="M0 0h64v68H0z" fill="url(#escBrillo)"/></g>`
    + `<path d="${FORMA}" fill="none" stroke="#0a1120" stroke-width="5"/><path d="${FORMA}" fill="none" stroke="#ffffff" stroke-width="2.4"/>`
    + `<text x="32" y="41" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="17" letter-spacing=".5" fill="#fff" stroke="#0a1120" stroke-width="3.2" paint-order="stroke">${d.corto}</text></svg>`;
}

// Degradado de brillo compartido por todos los escudos
const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.style.position = 'absolute';
defs.innerHTML = '<defs><linearGradient id="escBrillo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs>';
document.body.append(defs);
