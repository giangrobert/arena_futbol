// logos.js — Recorta cada logo de la hoja de patrocinadores (img/logos_sponsor.jpeg).
// logo('pragmatic') devuelve una promesa con un canvas listo para dibujar o usar como <img>.

import { LOGOS } from '../config.js';

let hoja = null;
const listos = new Map();

function cargarHoja() {
  hoja ||= new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = LOGOS.hoja; });
  return hoja;
}

export function logo(clave) {
  if (!listos.has(clave)) listos.set(clave, cargarHoja().then((img) => {
    const [x, y, w, h] = LOGOS.recortes[clave];
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
    return c;
  }));
  return listos.get(clave);
}

// Pone los logos en todos los <img data-logo="clave"> que haya dentro de raiz
export function pintarLogos(raiz) {
  for (const el of raiz.querySelectorAll('img[data-logo]')) logo(el.dataset.logo).then((c) => { el.src = c.toDataURL('image/png'); }).catch(() => {});
}
